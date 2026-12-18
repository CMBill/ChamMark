import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

function fail(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
let shaArg = '';
for (let index = 0; index < args.length; index += 1) {
  if (args[index] === '--sha') {
    shaArg = args[index + 1] ?? '';
    index += 1;
  } else {
    fail(`Unknown argument: ${args[index]}`);
  }
}

const sha = (shaArg || process.env.COMMIT_SHA || process.env.GITHUB_SHA || '')
  .trim()
  .toLowerCase();
if (!/^[0-9a-f]{7,40}$/.test(sha)) {
  fail('Expected a 7-40 character hexadecimal commit SHA via --sha, COMMIT_SHA or GITHUB_SHA.');
}

const shortSha = sha.slice(0, 7);
const baseConfigPath = fileURLToPath(new URL('../src-tauri/tauri.conf.json', import.meta.url));
const config = JSON.parse(readFileSync(baseConfigPath, 'utf8'));
const baseVersion = typeof config.version === 'string' ? config.version.split('+')[0] : '';
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(baseVersion)) {
  fail(`Invalid base version in src-tauri/tauri.conf.json: ${JSON.stringify(config.version)}`);
}

const version = `${baseVersion}-${shortSha}`;

// Write a real config file instead of passing JSON on the command line:
// PowerShell strips embedded double quotes from native-command arguments.
const configFile = join(process.env.RUNNER_TEMP || tmpdir(), 'chammark-tauri-ci-config.json');
writeFileSync(configFile, `${JSON.stringify({ version }, null, 2)}\n`);
const overrideConfigPath = configFile.replace(/\\/g, '/');

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `version=${version}\nshort_sha=${shortSha}\nbase_version=${baseVersion}\nconfig_path=${overrideConfigPath}\n`,
  );
}

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      '### ChamMark build version',
      '',
      `- Version: \`${version}\``,
      `- Base version: \`${baseVersion}\``,
      `- Commit: \`${sha}\``,
      '',
    ].join('\n'),
  );
}

console.log(`CI build version: ${version} (commit ${sha})`);
