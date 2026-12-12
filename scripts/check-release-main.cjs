'use strict';

const { execFileSync } = require('node:child_process');

function requireReleaseMain(cwd) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const branch = git('branch', '--show-current');
  if (branch !== 'main' || (process.env.GITHUB_REF && process.env.GITHUB_REF !== 'refs/heads/main')) {
    throw new Error('Release work must run from the main branch.');
  }
  const changes = git('status', '--porcelain', '--untracked-files=no');
  if (changes) throw new Error('Commit tracked changes before preparing a release:\n' + changes);
  const commit = git('rev-parse', 'HEAD');
  const remote = git('ls-remote', '--exit-code', 'origin', 'refs/heads/main').split(/\s+/)[0];
  if (commit !== remote) throw new Error('Release source must match the current origin/main commit.');
  return commit;
}

module.exports = { requireReleaseMain };

if (require.main === module) {
  try {
    console.log(requireReleaseMain(process.cwd()));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
