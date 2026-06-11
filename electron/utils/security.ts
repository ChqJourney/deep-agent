import path from 'path';

const DANGEROUS_COMMANDS = [
  /^rm\s+-rf\s+\//,
  /^rm\s+-rf\s+\.$/,
  /^format\s/,
  /^mkfs\./,
  /^dd\s+if=.+of=\/(dev\/sd|dev\/hd|dev\/disk)/,
  />\s*\/dev\/null.*>&\s*1.*\bsudo\b/,
  /:(){ :|:& };:/, // fork bomb
  /^chmod\s+-R\s+777\s+\//,
  /^del\s+\/f\s+\/s\s+\/q\s+c:\\/i,
  /^rd\s+\/s\s+\/q\s+c:\\/i,
];

export function isDangerousCommand(command: string): boolean {
  const normalized = command.trim().toLowerCase();
  return DANGEROUS_COMMANDS.some((pattern) => pattern.test(normalized));
}

export function resolveWorkspacePath(filePath: string, workspaceRoot: string): string {
  const resolved = path.resolve(workspaceRoot, filePath);
  const relative = path.relative(workspaceRoot, resolved);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Path traversal detected: ${filePath}`);
  }

  return resolved;
}

export function isWithinWorkspace(filePath: string, workspaceRoot: string): boolean {
  try {
    resolveWorkspacePath(filePath, workspaceRoot);
    return true;
  } catch {
    return false;
  }
}
