const GATE_MODULE_SPECIFIER = '../src/config/rfc-source-attribution-governance-gate.ts';

function formatImportRuntimeError(error, pretty) {
  const message = error instanceof Error ? error.message : String(error);
  return formatOutput(
    {
      gate: 'rfc-source-attribution-governance',
      status: 'error',
      error: {
        code: 'UNSUPPORTED_TYPESCRIPT_RUNTIME',
        message:
          `Unable to load ${GATE_MODULE_SPECIFIER}. ` +
          'Run with a Node.js runtime that supports TypeScript ESM imports. ' +
          `Details: ${message}`
      }
    },
    pretty
  );
}

function parseArgs(argv) {
  const options = {};
  let pretty = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === '--pretty') {
      pretty = true;
      continue;
    }

    if (token === '--help' || token === '-h') {
      return { help: true, pretty, options };
    }

    if (!token.startsWith('--')) {
      throw new Error(`Unexpected argument: ${token}`);
    }

    const key = token.slice(2);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new Error(`Missing value for --${key}`);
    }

    index += 1;
    if (key === 'root') {
      options.rootDir = value;
    } else if (key === 'change-id') {
      options.changeId = value;
    } else if (key === 'baseline-ref') {
      options.baselineRef = value;
    } else if (key === 'metadata') {
      options.metadataPath = value;
    } else {
      throw new Error(`Unknown option: --${key}`);
    }
  }

  return {
    help: false,
    pretty,
    options
  };
}

function formatOutput(payload, pretty) {
  return JSON.stringify(payload, null, pretty ? 2 : 0);
}

function printHelp() {
  process.stdout.write(
    [
      'Usage: verify-rfc-source-attribution-governance [options]',
      '',
      'Options:',
      '  --root <path>          Repository root (defaults to cwd)',
      '  --change-id <id>       Change ID under openspec/changes (default: rfc-assistant-governance-alignment-wave-2)',
      '  --baseline-ref <ref>   Git ref for baseline source comparison (default: origin/main)',
      '  --metadata <path>      Override governance metadata JSON path',
      '  --pretty               Pretty-print JSON output',
      '  -h, --help             Show help'
    ].join('\n')
  );
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stdout.write(
      JSON.stringify(
        {
          gate: 'rfc-source-attribution-governance',
          status: 'error',
          error: {
            code: 'INVALID_ARGUMENTS',
            message
          }
        },
        null,
        2
      )
    );
    process.exitCode = 2;
    return;
  }

  if (parsed.help) {
    printHelp();
    return;
  }

  let gateModule;
  try {
    gateModule = await import(GATE_MODULE_SPECIFIER);
  } catch (error) {
    process.stdout.write(formatImportRuntimeError(error, parsed.pretty));
    process.exitCode = 2;
    return;
  }

  const {
    SourceAttributionGovernanceGateError,
    runRfcSourceAttributionGovernanceGate
  } = gateModule;

  try {
    const payload = runRfcSourceAttributionGovernanceGate(parsed.options);
    process.stdout.write(formatOutput(payload, parsed.pretty));
    process.exitCode = payload.status === 'fail' ? 1 : 0;
  } catch (error) {
    if (error instanceof SourceAttributionGovernanceGateError) {
      process.stdout.write(
        formatOutput(
          {
            gate: 'rfc-source-attribution-governance',
            status: 'error',
            error: {
              code: error.code,
              message: error.message
            }
          },
          parsed.pretty
        )
      );
      process.exitCode = 2;
      return;
    }

    const message = error instanceof Error ? error.message : String(error);
    process.stdout.write(
      formatOutput(
        {
          gate: 'rfc-source-attribution-governance',
          status: 'error',
          error: {
            code: 'UNEXPECTED_ERROR',
            message
          }
        },
        parsed.pretty
      )
    );
    process.exitCode = 2;
  }
}

void main();
