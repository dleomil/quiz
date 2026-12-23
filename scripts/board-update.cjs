'use strict';
const { execFileSync } = require('node:child_process');
const MAPPING = {
  Backlog: 'Todo',
  Ready: 'Todo',
  'In Progress': 'In Progress',
  'In Review': 'In Progress',
  Blocked: 'In Progress',
  Done: 'Done',
  Cancelado: 'Done',
};
function check(value, message) {
  if (!value) throw new Error(message);
  return value;
}
function parse(args) {
  const out = {};
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    check(
      ['--issue', '--workflow', '--pr', '--apply'].includes(key) &&
        !Object.hasOwn(out, key.slice(2)),
      'Argumento invalido ou duplicado',
    );
    out[key.slice(2)] =
      key === '--apply' ? true : check(args[++i], 'Valor ausente');
  }
  check(
    /^[1-9]\d*$/.test(out.issue) && Number.isSafeInteger(Number(out.issue)),
    'Issue invalida',
  );
  check(Object.hasOwn(MAPPING, out.workflow), 'Workflow invalido');
  check(
    out.pr === undefined ||
      (/^[1-9]\d*$/.test(out.pr) && Number.isSafeInteger(Number(out.pr))),
    'PR invalido',
  );
  check(out.workflow !== 'Done' || out.pr, 'Done exige --pr');
  return out;
}
function github(query, variables) {
  const args = ['api', 'graphql', '-f', `query=${query}`];
  for (const [key, value] of Object.entries(variables))
    if (value !== null)
      args.push(typeof value === 'string' ? '-f' : '-F', `${key}=${value}`);
  let response;
  try {
    response = JSON.parse(
      execFileSync('gh', args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
      }),
    );
  } catch {
    throw new Error(
      'Falha no GitHub CLI: confira autenticacao, acesso e conectividade',
    );
  }
  check(
    !response.errors && response.data,
    'Resposta GraphQL incompleta ou com erros',
  );
  return response.data;
}
function pages(read) {
  const nodes = [],
    cursors = new Set();
  let cursor = null;
  do {
    const page = read(cursor);
    check(
      page &&
        Array.isArray(page.nodes) &&
        page.pageInfo &&
        typeof page.pageInfo.hasNextPage === 'boolean' &&
        page.nodes.every(Boolean),
      'Paginacao incompleta',
    );
    nodes.push(...page.nodes);
    if (!page.pageInfo.hasNextPage) return nodes;
    cursor = page.pageInfo.endCursor;
    check(
      typeof cursor === 'string' && cursor && !cursors.has(cursor),
      'Cursor invalido',
    );
    cursors.add(cursor);
  } while (cursor !== null);
}
const PAGE = 'pageInfo { hasNextPage endCursor }';
function one(values, label) {
  check(values.length === 1, `Ausente ou duplicado: ${label}`);
  return values[0];
}
function snapshot(options, api) {
  const project = api(
    'query { user(login:"dleomil") { projectV2(number:1) { id title } } }',
    {},
  ).user?.projectV2;
  check(
    project?.id && project.title === 'Quiz Product Roadmap',
    'Project invalido',
  );
  const fields = pages(
    (cursor) =>
      api(
        `query($id:ID!,$cursor:String) { node(id:$id) { ... on ProjectV2 { fields(first:100,after:$cursor) { nodes { ... on ProjectV2FieldCommon { id name } ... on ProjectV2SingleSelectField { dataType options { id name } } } ${PAGE} } } } }`,
        { id: project.id, cursor },
      ).node?.fields,
  );
  const selected = {};
  for (const name of ['Status', 'Workflow']) {
    const field = one(
      fields.filter((f) => f.name === name),
      name,
    );
    check(
      field.id &&
        field.dataType === 'SINGLE_SELECT' &&
        Array.isArray(field.options),
      `Campo incompativel: ${name}`,
    );
    const expected =
      name === 'Status'
        ? [...new Set(Object.values(MAPPING))]
        : Object.keys(MAPPING);
    for (const value of expected)
      check(
        one(
          field.options.filter((o) => o.name === value),
          value,
        ).id,
        'Opcao sem ID',
      );
    check(
      new Set(field.options.map((o) => o.id)).size === field.options.length &&
        new Set(field.options.map((o) => o.name)).size === field.options.length,
      'Opcoes duplicadas',
    );
    selected[name] = field;
  }
  const issue = api(
    'query($number:Int!) { repository(owner:"dleomil",name:"quiz") { issue(number:$number) { id number url state stateReason } } }',
    { number: Number(options.issue) },
  ).repository?.issue;
  check(
    issue?.id &&
      issue.number === Number(options.issue) &&
      issue.url === `https://github.com/dleomil/quiz/issues/${options.issue}` &&
      ['OPEN', 'CLOSED'].includes(issue.state),
    'Issue incompleta',
  );
  const items = pages(
    (cursor) =>
      api(
        `query($id:ID!,$cursor:String) { node(id:$id) { ... on Issue { projectItems(first:100,after:$cursor) { nodes { id project { id } } ${PAGE} } } } }`,
        { id: issue.id, cursor },
      ).node?.projectItems,
  );
  const item = one(
    items.filter((i) => i.project?.id === project.id),
    'item no Project',
  );
  check(item.id, 'Item sem ID');
  const values = pages(
    (cursor) =>
      api(
        `query($id:ID!,$cursor:String) { node(id:$id) { ... on ProjectV2Item { fieldValues(first:100,after:$cursor) { nodes { ... on ProjectV2ItemFieldSingleSelectValue { optionId name field { ... on ProjectV2SingleSelectField { id } } } } ${PAGE} } } } }`,
        { id: item.id, cursor },
      ).node?.fieldValues,
  );
  const before = {};
  for (const [name, field] of Object.entries(selected)) {
    const found = values.filter((v) => v.field?.id === field.id);
    check(found.length <= 1, 'Valores duplicados');
    if (found.length)
      check(
        field.options.some(
          (o) => o.id === found[0].optionId && o.name === found[0].name,
        ),
        'Valor incompativel',
      );
    before[name] = found[0]?.name ?? null;
  }
  let pr = null;
  if (options.workflow === 'Cancelado')
    check(
      issue.state === 'CLOSED' && issue.stateReason === 'NOT_PLANNED',
      'Cancelado exige NOT_PLANNED',
    );
  if (options.workflow === 'Done') {
    check(
      issue.state === 'CLOSED' && issue.stateReason === 'COMPLETED',
      'Done exige COMPLETED',
    );
    pr = api(
      'query($number:Int!) { repository(owner:"dleomil",name:"quiz") { pullRequest(number:$number) { id state mergedAt baseRefName repository { nameWithOwner } } } }',
      { number: Number(options.pr) },
    ).repository?.pullRequest;
    check(
      pr?.id &&
        pr.state === 'MERGED' &&
        pr.mergedAt &&
        // develop permanece aceita apenas para PRs historicos integrados antes da virada.
        ['main', 'develop'].includes(pr.baseRefName) &&
        pr.repository?.nameWithOwner === 'dleomil/quiz',
      'PR inelegivel',
    );
    const links = pages(
      (cursor) =>
        api(
          `query($id:ID!,$cursor:String) { node(id:$id) { ... on PullRequest { closingIssuesReferences(first:100,after:$cursor) { nodes { id } ${PAGE} } } } }`,
          { id: pr.id, cursor },
        ).node?.closingIssuesReferences,
    );
    check(
      links.some((i) => i.id === issue.id),
      'PR sem vinculo com a issue',
    );
  }
  return { project, selected, issue, item, before, pr };
}
function execute(args, api = github) {
  const result = {
    issue: null,
    item: null,
    before: null,
    target: null,
    observed: null,
    result: 'error',
    errors: [],
  };
  let options,
    initial,
    wrote = false;
  try {
    options = parse(args);
    result.issue = Number(options.issue);
    result.target = {
      Status: MAPPING[options.workflow],
      Workflow: options.workflow,
    };
    initial = snapshot(options, api);
    result.item = initial.item.id;
    result.before = initial.before;
    result.observed = initial.before;
    const changes = Object.keys(result.target).filter(
      (k) => initial.before[k] !== result.target[k],
    );
    if (!options.apply || !changes.length) {
      result.result = changes.length ? 'dry-run' : 'unchanged';
      return result;
    }
    check(
      JSON.stringify(snapshot(options, api)) === JSON.stringify(initial),
      'Estado alterado desde a proposta',
    );
    for (const name of changes) {
      const field = initial.selected[name],
        option = field.options.find((o) => o.name === result.target[name]);
      wrote = true;
      result.observed = null;
      const response = api(
        'mutation($project:ID!,$item:ID!,$field:ID!,$option:String!) { updateProjectV2ItemFieldValue(input:{projectId:$project,itemId:$item,fieldId:$field,value:{singleSelectOptionId:$option}}) { projectV2Item { id } } }',
        {
          project: initial.project.id,
          item: initial.item.id,
          field: field.id,
          option: option.id,
        },
      );
      check(
        response.updateProjectV2ItemFieldValue?.projectV2Item?.id ===
          initial.item.id,
        'Confirmacao de escrita incompleta',
      );
    }
    result.observed = snapshot(options, api).before;
    check(
      JSON.stringify(result.observed) === JSON.stringify(result.target),
      'Estado final divergente',
    );
    result.result = 'applied';
  } catch (error) {
    result.errors.push(error.message);
    if (wrote) {
      result.observed = null;
      try {
        result.observed = snapshot(options, api).before;
      } catch (readError) {
        result.errors.push(`Estado efetivo indisponivel: ${readError.message}`);
      }
    }
  }
  return result;
}
if (require.main === module) {
  const result = execute(process.argv.slice(2));
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exitCode = result.errors.length ? 1 : 0;
}
module.exports = { MAPPING, parse, pages, execute, github };
