import * as fs from 'fs';
import * as path from 'path';
import { Cdk8sTeamJsiiProject } from '@cdk8s/projen-common';

// the version of k8s this branch supports
const SPEC_VERSION = fs.readFileSync('projenrc/latest-k8s-version.txt', 'utf-8');
const K8S_VERSION = `1.${SPEC_VERSION}.0`;

// the latest version of k8s we support
const LATEST_SUPPORTED_K8S_VERSION = Number(SPEC_VERSION);

const backportBranches = [
  `k8s-${LATEST_SUPPORTED_K8S_VERSION - 1}/main`,
  `k8s-${LATEST_SUPPORTED_K8S_VERSION - 2}/main`,
];

const project = new Cdk8sTeamJsiiProject({
  name: `cdk8s-plus-${SPEC_VERSION}`,
  description: `cdk8s+ is a software development framework that provides high level abstractions for authoring Kubernetes applications. cdk8s-plus-${SPEC_VERSION} synthesizes Kubernetes manifests for Kubernetes ${K8S_VERSION}`,
  projenrcTs: true,
  repoName: 'cdk8s-plus',

  keywords: [
    'cdk',
    'kubernetes',
    'k8s',
    'constructs',
    'containers',
    'configuration',
    'microservices',
  ],

  peerDeps: [
    'cdk8s',
    'constructs@^10.8.1',
  ],
  deps: [
    'minimatch',
  ],
  bundledDeps: [
    'minimatch',
  ],
  devDeps: [
    'constructs@^10.8.1',
    'cdk8s',
    'cdk8s-cli',
    'constructs@^10.8.1',
    'snake-case',
    '@cdk8s/projen-common',
  ],

  majorVersion: 2,
  releaseTagPrefix: `cdk8s-plus-${SPEC_VERSION}/`,
  releaseWorkflowName: `release-k8s.${SPEC_VERSION}`,
  defaultReleaseBranch: `k8s-${SPEC_VERSION}/main`,
  githubOptions: {
    // use mergify because merge queues don't support branch patterns
    mergify: true,
    mergeQueue: false,
  },

  golangBranch: `k8s.${SPEC_VERSION}`,
  depsUpgradeOptions: {
    workflowOptions: {
      branches: [
        // Support the 3 latest major versions
        `k8s-${LATEST_SUPPORTED_K8S_VERSION}/main`,
        `k8s-${LATEST_SUPPORTED_K8S_VERSION - 1}/main`,
        `k8s-${LATEST_SUPPORTED_K8S_VERSION - 2}/main`,
      ],
    },
  },
  backport: true,
  backportBranches,
  triageOptions: {
    // so that every PR is backported by default
    prLabels: backportBranches.map(b => `backport-to-${b}`),
  },
});

// not using `npmAccess` property because projen omits values that are
// identical to npm defaults.
project.package.addField('publishConfig', { access: 'public' });

project.gitignore.exclude('.vscode/', '.idea/');

const importdir = path.join('src', 'imports');

project.addTask('import', {
  exec: `cdk8s -l typescript -o ${importdir} import k8s@${K8S_VERSION}`,
  description: 'Updates imports based on latest version of cdk8s-cli.',
});

const docgenTask = project.tasks.tryFind('docgen')!;
docgenTask.reset();
for (const lang of ['typescript', 'python', 'java']) {
  const genTask = project.addTask(`docgen:${lang}`);
  const output = `docs/${lang}.md`;
  genTask.exec(`mkdir -p docs && jsii-docgen -l ${lang} -o ${output}`);
  docgenTask.spawn(genTask);
  // ignoring since it creates merge conflicts in
  // the backport PR's.
  project.gitignore.exclude(output);
}

// Allow skipping tests in build based on an env variable
// This is only used by the package integrity check running outside the repo
// While this check needs to replicate the release, it does not need to run tests
project.testTask.addCondition("node -e \"if (process.env.SKIP_TESTS==='1') process.exit(1)\"");

// Projen task to update references to old versions of cdk8s-plus
const versionTaskObject = project.addTask('rotate');
versionTaskObject.exec('ts-node projenrc/rotate.ts ' + SPEC_VERSION);

project.synth();
