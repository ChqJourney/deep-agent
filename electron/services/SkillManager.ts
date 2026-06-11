import { ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { app } from 'electron';
import type { Skill } from '../preload';

const USER_SKILLS_DIR = path.join(app.getPath('userData'), 'skills');

function ensureUserSkillsDir() {
  if (!fs.existsSync(USER_SKILLS_DIR)) {
    fs.mkdirSync(USER_SKILLS_DIR, { recursive: true });
  }
}

function parseSkill(filePath: string): Skill | null {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const parsed = matter(content);
    const data = parsed.data as Record<string, unknown>;

    return {
      id: (data.id as string) || path.basename(filePath, '.skill.md'),
      name: (data.name as string) || 'Unnamed Skill',
      version: (data.version as string) || '1.0.0',
      description: (data.description as string) || '',
      tools: Array.isArray(data.tools) ? (data.tools as string[]) : [],
      model: data.model as string | undefined,
      temperature: typeof data.temperature === 'number' ? data.temperature : undefined,
      content: parsed.content,
      resources: typeof data.resources === 'object' && data.resources !== null
        ? (data.resources as Record<string, string>)
        : {},
      path: filePath,
    };
  } catch (error) {
    console.error(`Failed to parse skill: ${filePath}`, error);
    return null;
  }
}

function loadBuiltInSkills(): Skill[] {
  const skillsDir = path.join(process.resourcesPath || process.cwd(), 'skills');
  if (!fs.existsSync(skillsDir)) return [];

  const skills: Skill[] = [];
  const files = fs.readdirSync(skillsDir).filter((f) => f.endsWith('.skill.md'));

  for (const file of files) {
    const skill = parseSkill(path.join(skillsDir, file));
    if (skill) skills.push({ ...skill, isBuiltin: true });
  }

  return skills;
}

function loadUserSkills(): Skill[] {
  ensureUserSkillsDir();
  const skills: Skill[] = [];
  const files = fs.readdirSync(USER_SKILLS_DIR).filter((f) => f.endsWith('.skill.md'));

  for (const file of files) {
    const skill = parseSkill(path.join(USER_SKILLS_DIR, file));
    if (skill) skills.push(skill);
  }

  return skills;
}

export function registerSkillsIPC() {
  ipcMain.handle('skills:list', async () => {
    const builtin = loadBuiltInSkills();
    const user = loadUserSkills();
    return [...builtin, ...user];
  });

  ipcMain.handle('skills:load', async (_, filePath: string) => {
    return parseSkill(filePath);
  });

  ipcMain.handle('skills:import', async () => {
    // For now, return null. In a full implementation, this would open a file dialog
    // and copy the selected .skill.md to USER_SKILLS_DIR
    return null;
  });
}
