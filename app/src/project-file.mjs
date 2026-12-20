export const PROJECT_EXTENSION = 'teamo';
export const PROJECT_EXTENSIONS = Object.freeze([PROJECT_EXTENSION, 'museline']);
export const PROJECT_FILE_ACCEPT = PROJECT_EXTENSIONS.map(ext=>'.'+ext).join(',');
const projectSuffix = /\.(teamo|museline)$/i;

export function isProjectPath(file) {
  return typeof file==='string' && projectSuffix.test(file);
}
export function projectFilename(title) {
  const safe = String(title||'作品').replace(projectSuffix,'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/[. ]+$/,'').trim().slice(0,120);
  return (safe||'作品')+'.'+PROJECT_EXTENSION;
}
