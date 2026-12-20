const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { MAPPING, execute, pages } = require('../../scripts/board-update.cjs');
function fixture() {
  const state = { Status: 'Todo', Workflow: 'Backlog' },
    calls = [];
  const config = {
    reason: 'COMPLETED',
    prState: 'MERGED',
    base: 'develop',
    repo: 'dleomil/quiz',
    linked: true,
    writes: 0,
  };
  const fields = Object.entries({
    Status: [...new Set(Object.values(MAPPING))],
    Workflow: Object.keys(MAPPING),
  }).map(([name, options]) => ({
    id: name,
    name,
    dataType: 'SINGLE_SELECT',
    options: options.map((value) => ({ id: value, name: value })),
  }));
  const basePage = (nodes) => ({
    nodes,
    pageInfo: { hasNextPage: false, endCursor: null },
  });
  const api = (query, vars) => {
    calls.push(query);
    const page = (nodes) =>
      config.paginate && !vars.cursor
        ? { nodes: [], pageInfo: { hasNextPage: true, endCursor: 'next' } }
        : basePage(nodes);
    if (config.unreadable && config.writes)
      throw new Error('Leitura indisponivel');
    if (query.startsWith('mutation')) {
      config.writes++;
      if (config.fail === config.writes) throw new Error('Falha parcial');
      state[vars.field] = vars.option;
      return {
        updateProjectV2ItemFieldValue: { projectV2Item: { id: 'item' } },
      };
    }
    if (query.includes('projectV2(number')) {
      if (config.concurrent && calls.length > 5) state.Workflow = 'Ready';
      return {
        user: { projectV2: { id: 'project', title: 'Quiz Product Roadmap' } },
      };
    }
    if (query.includes('fields(first'))
      return {
        node: {
          fields: page(
            config.bad
              ? []
              : config.duplicate
                ? [...fields, fields[0]]
                : fields,
          ),
        },
      };
    if (query.includes('issue(number'))
      return {
        repository: {
          issue: {
            id: 'issue',
            number: 1,
            url: 'https://github.com/dleomil/quiz/issues/1',
            state: config.open ? 'OPEN' : 'CLOSED',
            stateReason: config.reason,
          },
        },
      };
    if (query.includes('projectItems'))
      return {
        node: {
          projectItems: page(
            config.absent ? [] : [{ id: 'item', project: { id: 'project' } }],
          ),
        },
      };
    if (query.includes('fieldValues'))
      return {
        node: {
          fieldValues: page(
            Object.entries(state).map(([name, value]) => ({
              field: { id: name },
              name: value,
              optionId: value,
            })),
          ),
        },
      };
    if (query.includes('pullRequest(number'))
      return {
        repository: {
          pullRequest: {
            id: 'pr',
            state: config.prState,
            mergedAt: '2026-12-01',
            baseRefName: config.base,
            repository: { nameWithOwner: config.repo },
          },
        },
      };
    if (query.includes('closingIssuesReferences'))
      return {
        node: {
          closingIssuesReferences: page(config.linked ? [{ id: 'issue' }] : []),
        },
      };
    throw new Error('Consulta inesperada');
  };
  return { state, config, api };
}
module.exports = { fixture };
if (require.main === module) {
  const args = (workflow) => [
    '--issue',
    '1',
    '--workflow',
    workflow,
    ...(workflow === 'Done' ? ['--pr', '2'] : []),
  ];
  {
    const f = fixture();
    f.config.paginate = true;
    assert.equal(execute(args('Done'), f.api).result, 'dry-run');
    f.config.fail = 2;
    f.config.unreadable = true;
    const failed = execute([...args('In Review'), '--apply'], f.api);
    assert.equal(failed.result, 'error');
    assert.equal(failed.observed, null);
  }
  for (const [workflow, status] of Object.entries(MAPPING)) {
    const f = fixture();
    if (workflow === 'Cancelado') f.config.reason = 'NOT_PLANNED';
    assert.equal(execute(args(workflow), f.api).errors.length, 0);
    assert.equal(f.config.writes, 0);
    const result = execute([...args(workflow), '--apply'], f.api);
    assert.equal(result.errors.length, 0);
    assert.deepEqual(f.state, { Status: status, Workflow: workflow });
    const writes = f.config.writes;
    assert.equal(
      execute([...args(workflow), '--apply'], f.api).result,
      'unchanged',
    );
    assert.equal(f.config.writes, writes);
  }
  {
    const f = fixture();
    f.config.base = 'main';
    assert.equal(execute([...args('Done'), '--apply'], f.api).errors.length, 0);
    assert.deepEqual(f.state, { Status: MAPPING.Done, Workflow: 'Done' });
  }
  for (const overrides of [
    { prState: 'OPEN' },
    { base: 'release/t3' },
    { repo: 'other/quiz' },
    { linked: false },
    { reason: 'NOT_PLANNED' },
    { open: true },
  ]) {
    const f = fixture();
    Object.assign(f.config, overrides);
    assert.equal(execute([...args('Done'), '--apply'], f.api).result, 'error');
    assert.equal(f.config.writes, 0);
  }
  for (const overrides of [
    { bad: true },
    { duplicate: true },
    { absent: true },
    { concurrent: true },
  ]) {
    const f = fixture();
    Object.assign(f.config, overrides);
    assert.equal(
      execute([...args('In Review'), '--apply'], f.api).result,
      'error',
    );
    assert.equal(f.config.writes, 0);
  }
  {
    const f = fixture();
    f.config.fail = 2;
    const result = execute([...args('In Review'), '--apply'], f.api);
    assert.equal(result.result, 'error');
    assert.deepEqual(result.observed, {
      Status: 'In Progress',
      Workflow: 'Backlog',
    });
    f.config.fail = null;
    assert.equal(
      execute([...args('In Review'), '--apply'], f.api).result,
      'applied',
    );
    assert.equal(f.config.writes, 3);
  }
  assert.equal(execute(args('Cancelado'), fixture().api).result, 'error');
  assert.equal(
    execute(args('Ready'), () => {
      throw new Error('Autenticacao');
    }).result,
    'error',
  );
  assert.deepEqual(
    pages((cursor) => ({
      nodes: [cursor ?? 'first'],
      pageInfo: { hasNextPage: cursor === null, endCursor: 'next' },
    })),
    ['first', 'next'],
  );
  assert.throws(() =>
    pages(() => ({
      nodes: [],
      pageInfo: { hasNextPage: true, endCursor: 'same' },
    })),
  );
  assert.throws(() => pages(() => ({})));
  for (const argv of [
    [],
    ['--issue', '0'],
    [...args('Ready'), '--apply', '--apply'],
    args('invalid'),
  ])
    assert.equal(execute(argv, fixture().api).result, 'error');
  const cli = spawnSync(
    process.execPath,
    ['scripts/board-update.cjs', ...args('Ready')],
    { encoding: 'utf8', env: { ...process.env, PATH: '' } },
  );
  assert.equal(cli.status, 1);
  assert.equal(JSON.parse(cli.stdout).result, 'error');
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'board-gh-'));
  try {
    const fake = path.join(temporary, 'gh');
    fs.writeFileSync(
      fake,
      '#!' +
        process.execPath +
        '\n' +
        'const {fixture}=require(' +
        JSON.stringify(path.join(__dirname, 'board-update.spec.cjs')) +
        ');' +
        'const a=process.argv.slice(2),q=a.find(v=>v.startsWith("query=")).slice(6);' +
        'const vars={}; for(let i=2;i<a.length;i+=2){const entry=a[i+1],split=entry.indexOf("="),key=entry.slice(0,split),raw=entry.slice(split+1);let value=raw;if(a[i]==="-F"){try{value=JSON.parse(raw);}catch{}}vars[key]=value;}' +
        'if(q==="fixture-types"){require("node:assert/strict").deepEqual(vars,{query:q,number:484,option:"70409832",id:"12345",cursor:"null"});process.stdout.write(JSON.stringify({data:{typed:true}}));process.exit(0);}' +
        'if(q.includes("issue(number")) require("node:assert/strict").equal(typeof vars.number,"number");' +
        'if(q.startsWith("mutation")) process.exit(99);' +
        'process.stdout.write(JSON.stringify({data:fixture().api(q,{})}));',
    );
    fs.chmodSync(fake, 0o700);
    const dry = spawnSync(
      process.execPath,
      ['scripts/board-update.cjs', ...args('In Review')],
      { encoding: 'utf8', env: { ...process.env, PATH: temporary } },
    );
    assert.equal(dry.status, 0, dry.stdout + dry.stderr);
    assert.equal(JSON.parse(dry.stdout).result, 'dry-run');
    const typed = spawnSync(
      process.execPath,
      [
        '-e',
        `const {github}=require('./scripts/board-update.cjs');
        require('node:assert/strict').deepEqual(github('fixture-types', {
          number: 484, option: '70409832', id: '12345', cursor: 'null',
        }), {typed: true});`,
      ],
      { encoding: 'utf8', env: { ...process.env, PATH: temporary } },
    );
    assert.equal(typed.status, 0, typed.stdout + typed.stderr);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
  console.log(
    'board-update: mapeamento, elegibilidade, concorrencia, falha e retomada OK',
  );
}
