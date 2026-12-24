const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { execFileSync, spawnSync } = require('node:child_process');

const TESTS = [
  'curriculum-delivery',
  'curriculum-status',
  'subject-run',
  'auth-status',
  'editorial-agent-runner',
  'agent-event-capture',
  'writer-agent-runner',
  'verifier-comparison',
  'editorial-recovery',
  'agent-capability-model',
  'codex-agent-validator',
  'direct-curation',
  'delegated-approval',
  'subject-verification',
  'subject-scope',
  'verify-selection',
  'subject-integration',
  'direct-curation-capture',
];
const INFRA = new Set([
  'AGENTS.md',
  'package.json',
  'scripts/curriculum-status.cjs',
  'scripts/curriculum-release.cjs',
  'scripts/curriculum-preview.cjs',
  'scripts/curriculum-delivery.cjs',
  'scripts/curriculum-update.cjs',
  'scripts/document-catalog.cjs',
  'tests/governance/document-catalog.spec.cjs',
  'js/data/curriculum-registry.js',
  'scripts/curriculum-prepare.cjs',
  'config/editorial-criteria.json',
  'curriculum/active.json',
  '.github/workflows/pr-governance.yml',
  'config/content-delivery-policy.json',
  'config/document-catalog.json',
  'config/governance-guidelines.json',
  'config/agent-capabilities.json',
  '.codex/agents/content-curator.toml',
  '.codex/agents/pedagogical-quality.toml',
  'docs/specs/agent-context-and-auth.md',
  'docs/specs/final-exams-november-2026-intake.md',
  'docs/specs/content-delivery-contract.md',
  'docs/specs/editorial-agent-output-contract.md',
  'docs/harness/subject-update-procedure.md',
  'scripts/agent-auth.cjs',
  'scripts/agent-cli-events.cjs',
  'scripts/run-editorial-agent.cjs',
  'scripts/content-delivery.cjs',
  'scripts/direct-curation.cjs',
  'scripts/delegated-approval.cjs',
  'scripts/subject-verification.cjs',
  'scripts/subject-scope.cjs',
  'scripts/verify-local.cjs',
  'scripts/capture-direct-editorial.cjs',
  'scripts/subject-run.cjs',
  'tests/helpers/subject-synthetic.cjs',
  'tests/agents/context-test-support.cjs',
  'tests/agents/evaluation-test-support.cjs',
  'tests/ui/content-delivery.spec.cjs',
  ...TESTS.map((name) => `tests/agents/${name}.spec.cjs`),
]);
const CURRICULUM_TESTS = [
  'curriculum-delivery',
  'curriculum-status',
  'verify-selection',
];
const CURRICULUM_TOOLS = new Set([
  'scripts/curriculum-status.cjs',
  'scripts/curriculum-release.cjs',
  'scripts/curriculum-preview.cjs',
  'scripts/curriculum-delivery.cjs',
  'scripts/curriculum-update.cjs',
  'scripts/curriculum-prepare.cjs',
  'scripts/document-catalog.cjs',
  'tests/governance/document-catalog.spec.cjs',
  'scripts/verify-local.cjs',
  'config/editorial-criteria.json',
  'config/document-catalog.json',
  'curriculum/active.json',
  'AGENTS.md',
  'docs/specs/agent-workflow-evolution.md',
  ...CURRICULUM_TESTS.map((name) => `tests/agents/${name}.spec.cjs`),
]);
const GOVERNANCE_FILES = new Set([
  'config/ssh-allowed-signers',
  'config/github-branch-protection/main-trunk.json',
  'config/github-repository-rulesets/trunk-main.json',
  'tests/governance/commit-signatures.spec.cjs',
  'tests/governance/github-trunk-protection.spec.cjs',
]);
const DOCUMENTATION_SUPPORT = new Set([
  'config/governance-guidelines.json',
  'config/document-catalog.json',
  'scripts/verify-local.cjs',
  'tests/agents/verify-selection.spec.cjs',
]);
function isSkill(file) {
  return /^\.agents\/skills\/quiz-[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/.test(
    file,
  );
}
function isDocument(file) {
  return (
    file === 'AGENTS.md' || file === 'README.md' || /^docs\/.+\.md$/.test(file)
  );
}
function checkDocumentationScope(files, before, after) {
  const changed = new Set(files.filter(isDocument));
  const unchanged = (catalog) => ({
    ...catalog,
    documents: catalog.documents.filter((doc) => !changed.has(doc.path)),
  });
  if (JSON.stringify(unchanged(before)) !== JSON.stringify(unchanged(after)))
    throw new Error('alteracao fora do escopo documental');
}
function checkGovernanceProjection(catalog, before, after) {
  const expected = require('./document-catalog.cjs').projectGovernance(
    catalog,
    before,
  );
  if (!require('node:util').isDeepStrictEqual(expected, after))
    throw new Error('alteracao independente nas diretrizes de governanca');
}
const BOARD_FILES = new Set([
  'scripts/board-update.cjs',
  'tests/agents/board-update.spec.cjs',
  'docs/github/github-project-guide.md',
  'docs/specs/agent-workflow-evolution.md',
  'AGENTS.md',
  'config/document-catalog.json',
]);
function profileFor(files) {
  if (!files.length) return 'unchanged';
  if (files.every((file) => GOVERNANCE_FILES.has(file))) return 'governance';
  if (
    files.some(
      (f) =>
        f === 'scripts/board-update.cjs' ||
        f === 'tests/agents/board-update.spec.cjs',
    ) &&
    files.every((f) => BOARD_FILES.has(f))
  )
    return 'board-tooling';
  if (
    files.some(isDocument) &&
    files.every((file) => isDocument(file) || DOCUMENTATION_SUPPORT.has(file))
  )
    return 'documentation';
  if (files.length && files.every((file) => file === 'curriculum/active.json'))
    return 'curriculum';
  if (
    files.length &&
    files.every((file) => CURRICULUM_TOOLS.has(file) || isSkill(file))
  )
    return 'curriculum-tooling';
  if (files.some((f) => f.startsWith('curriculum/releases/')))
    return 'publication';
  if (files.includes('.github/subject-delivery.json')) return 'subject';
  if (
    files.every(
      (file) =>
        INFRA.has(file) ||
        BOARD_FILES.has(file) ||
        CURRICULUM_TOOLS.has(file) ||
        isSkill(file) ||
        (files.some(isSkill) &&
          file === 'docs/specs/agent-workflow-evolution.md'),
    )
  )
    return 'infrastructure';
  return 'legacy';
}
function execute(args) {
  const root = path.resolve(__dirname, '..');
  const options = { '--base-ref': 'origin/main', '--head-ref': 'WORKTREE' };
  for (let i = 0; i < args.length; i += 2) {
    if (
      !Object.hasOwn(options, args[i]) ||
      !/^[a-zA-Z0-9_./-]+$/.test(args[i + 1] || '') ||
      args[i + 1].startsWith('-')
    )
      throw new Error('referencia invalida');
    options[args[i]] = args[i + 1];
  }
  const base = options['--base-ref'],
    head = options['--head-ref'];
  const git = (values) =>
    execFileSync('git', values, { cwd: root, encoding: 'utf8' });
  if (
    head !== 'WORKTREE' &&
    git(['rev-parse', 'HEAD']).trim() !== git(['rev-parse', head]).trim()
  )
    throw new Error('workspace diverge do head validado');
  const files = [
    ...new Set(
      [
        ...git([
          'diff',
          '--name-only',
          '--no-renames',
          base,
          ...(head === 'WORKTREE' ? [] : [head]),
        ])
          .trim()
          .split('\n'),
        ...(head === 'WORKTREE'
          ? git(['ls-files', '--others', '--exclude-standard'])
              .trim()
              .split('\n')
          : []),
      ].filter(Boolean),
    ),
  ];
  if (
    head !== 'WORKTREE' &&
    git(['status', '--porcelain', '--untracked-files=no']).trim()
  )
    throw new Error('workspace alterado fora do head validado');
  const wiring = {
    'index.html': [
      '    <script defer src="js/data/content-catalog.js',
      '    <script defer src="js/data/curriculum-registry.js"></script>\n',
    ],
    'js/data/content-catalog.js': [
      '  function getPublished()',
      "  if (typeof window !== 'undefined' && Array.isArray(window.quizCurricula)) {\n    contentSets.unshift(...window.quizCurricula.slice().reverse());\n  }\n\n",
    ],
  };
  const scoped =
    files.includes('js/data/curriculum-registry.js') &&
    files.every((f) => INFRA.has(f) || Object.hasOwn(wiring, f)) &&
    Object.entries(wiring).every(([f, [anchor, addition]]) => {
      const before = git(['show', base + ':' + f]);
      return (
        before.split(anchor).length === 2 &&
        fs.readFileSync(path.join(root, f), 'utf8') ===
          before.replace(anchor, addition + anchor)
      );
    });
  const profile = scoped ? 'infrastructure' : profileFor(files);
  console.log(`verify:local: ${profile} (${files.length} arquivos)`);
  if (profile === 'legacy')
    console.log(
      'verify:local: escopo desconhecido ou combinacao sem perfil homologado',
    );
  const command = (bin, values, env = {}) => {
    const started = performance.now();
    const result = spawnSync(bin, values, {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, ...env },
      shell: false,
    });
    console.log(
      `verify:local: ${path.basename(bin)} ${values.join(' ')} — ${Math.round(performance.now() - started)}ms — ${result.error || result.status !== 0 ? 'falhou' : 'ok'}`,
    );
    if (result.error || result.status !== 0)
      throw new Error(`verificacao falhou: ${bin} ${values.join(' ')}`);
  };
  if (profile === 'unchanged') {
    command('git', [
      'diff',
      '--check',
      base,
      ...(head === 'WORKTREE' ? [] : [head]),
    ]);
    return;
  }
  if (profile === 'publication') {
    require('./curriculum-release.cjs').verify(
      root,
      files,
      base,
      (ref, name) => git(['show', ref + ':' + name]),
      (ref) =>
        git(['ls-tree', '-r', '--name-only', ref, 'curriculum/releases'])
          .trim()
          .split('\n'),
    );
    command('git', ['diff', '--check']);
    return;
  }
  if (profile === 'legacy') {
    command('npm', ['test']);
    command('npm', ['run', 'lint']);
    command('npm', ['run', 'format:check']);
  } else {
    if (profile === 'governance') {
      command('npm', ['run', 'test:branch-policy']);
      command('npm', ['run', 'test:github-pr-ruleset']);
      command('npm', ['run', 'test:codex-safe-git']);
      command(process.execPath, ['tests/agents/verify-selection.spec.cjs']);
    }
    if (files.includes('curriculum/active.json') && profile !== 'subject') {
      command(process.execPath, ['scripts/curriculum-status.cjs']);
    }
    if (profile === 'curriculum')
      command(process.execPath, ['tests/agents/curriculum-status.spec.cjs']);
    if (profile === 'documentation') {
      const catalogPath = 'config/document-catalog.json';
      const before = JSON.parse(git(['show', base + ':' + catalogPath]));
      const after = JSON.parse(
        fs.readFileSync(path.join(root, catalogPath), 'utf8'),
      );
      checkDocumentationScope(files, before, after);
      if (files.includes('config/governance-guidelines.json')) {
        checkGovernanceProjection(
          after,
          JSON.parse(
            git(['show', base + ':config/governance-guidelines.json']),
          ),
          JSON.parse(
            fs.readFileSync(
              path.join(root, 'config/governance-guidelines.json'),
              'utf8',
            ),
          ),
        );
        command(process.execPath, [
          'scripts/governance-guidelines.cjs',
          'validate',
        ]);
        command(process.execPath, [
          'tests/governance/governance-guidelines.spec.cjs',
        ]);
      }
      command('git', [
        'diff',
        '--check',
        base,
        ...(head === 'WORKTREE' ? [] : [head]),
      ]);
      command(process.execPath, [
        'scripts/document-catalog.cjs',
        'validate',
        '--base-ref',
        base,
      ]);
      if (
        files.some(
          (file) => DOCUMENTATION_SUPPORT.has(file) && file !== catalogPath,
        )
      )
        command(process.execPath, ['tests/agents/verify-selection.spec.cjs']);
    }
    if (
      profile === 'board-tooling' ||
      (profile === 'infrastructure' && files.some((f) => BOARD_FILES.has(f)))
    ) {
      command(process.execPath, ['tests/agents/board-update.spec.cjs']);
      command(process.execPath, ['tests/agents/verify-selection.spec.cjs']);
      checkDocumentationScope(
        files,
        JSON.parse(git(['show', base + ':config/document-catalog.json'])),
        JSON.parse(
          fs.readFileSync(
            path.join(root, 'config/document-catalog.json'),
            'utf8',
          ),
        ),
      );
      command(process.execPath, [
        'scripts/document-catalog.cjs',
        'validate',
        '--base-ref',
        base,
      ]);
      command(process.execPath, ['tests/governance/document-catalog.spec.cjs']);
    }
    if (profile === 'curriculum-tooling') {
      for (const name of CURRICULUM_TESTS)
        command(process.execPath, [`tests/agents/${name}.spec.cjs`]);
      command(process.execPath, [
        'scripts/document-catalog.cjs',
        'validate',
        '--base-ref',
        base,
      ]);
      command(process.execPath, ['tests/governance/document-catalog.spec.cjs']);
    }
    if (profile === 'subject') {
      const { checkScope } = require('./subject-scope.cjs');
      const { verifyFromDisk } = require('./subject-verification.cjs');
      const readHead = (name) =>
        head === 'WORKTREE'
          ? fs.readFileSync(path.join(root, name), 'utf8')
          : git(['show', `${head}:${name}`]);
      const descriptor = JSON.parse(readHead('.github/subject-delivery.json'));
      checkScope(
        files,
        descriptor,
        (name) => git(['show', `${base}:${name}`]),
        readHead,
      );
      const result = verifyFromDisk(root, '.github/subject-delivery.json');
      if (result.errors.length) throw new Error(result.errors.join('\n'));
      const resultPath = path.join(
        require('node:os').tmpdir(),
        `subject-delivery-${require('node:crypto').randomUUID()}.json`,
      );
      fs.writeFileSync(resultPath, JSON.stringify(result), {
        flag: 'wx',
        mode: 0o600,
      });
      try {
        command(process.execPath, ['tests/ui/content-delivery.spec.cjs'], {
          CONTENT_DELIVERY_RESULT: resultPath,
        });
      } finally {
        fs.unlinkSync(resultPath);
      }
      const finalCheck = verifyFromDisk(root, '.github/subject-delivery.json');
      if (finalCheck.errors.length)
        throw new Error(finalCheck.errors.join('\n'));
    } else if (profile === 'infrastructure') {
      if (
        files.some(
          (file) =>
            isSkill(file) ||
            [
              'config/document-catalog.json',
              'scripts/document-catalog.cjs',
              'tests/governance/document-catalog.spec.cjs',
            ].includes(file),
        )
      ) {
        command(process.execPath, [
          'scripts/document-catalog.cjs',
          'validate',
          '--base-ref',
          base,
        ]);
        command(process.execPath, [
          'tests/governance/document-catalog.spec.cjs',
        ]);
      }
      for (const name of TESTS)
        command(process.execPath, [`tests/agents/${name}.spec.cjs`]);
    }
    const changedDocs = files.filter(
      (name) => name.endsWith('.md') && fs.existsSync(path.join(root, name)),
    );
    if (changedDocs.length) {
      const catalog = JSON.parse(
        fs.readFileSync(
          path.join(root, 'config/document-catalog.json'),
          'utf8',
        ),
      );
      for (const name of changedDocs) {
        const entry = catalog.documents.find((item) => item.path === name);
        const hash = require('node:crypto')
          .createHash('sha256')
          .update(fs.readFileSync(path.join(root, name)))
          .digest('hex');
        if (!entry || entry.sha256 !== hash)
          throw new Error(`catalogo documental diverge: ${name}`);
      }
    }
    const existing = files.filter((name) =>
      fs.existsSync(path.join(root, name)),
    );
    const code = existing.filter((name) => /\.(?:cjs|js)$/.test(name));
    if (code.length)
      command(process.execPath, ['node_modules/eslint/bin/eslint.js', ...code]);
    const formatted = existing.filter((name) =>
      /\.(?:cjs|js|json|md|yml)$/.test(name),
    );
    if (formatted.length)
      command(process.execPath, [
        'node_modules/prettier/bin/prettier.cjs',
        '--check',
        ...formatted,
      ]);
  }
  command('git', ['diff', '--check']);
}
function run(args = process.argv.slice(2)) {
  const started = performance.now();
  let result = 'falhou';
  try {
    execute(args);
    result = 'ok';
  } finally {
    console.log(
      `verify:local: total ${Math.round(performance.now() - started)}ms — ${result}`,
    );
  }
}
if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error(`verify:local: ${error.message}`);
    process.exitCode = 1;
  }
}
module.exports = {
  profileFor,
  checkDocumentationScope,
  checkGovernanceProjection,
  run,
};
