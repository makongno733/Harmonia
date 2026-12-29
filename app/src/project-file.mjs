export const PROJECT_EXTENSION = 'teamo';
export const BUNDLE_EXTENSION = 'harmonia';
export const PROJECT_EXTENSIONS = Object.freeze([PROJECT_EXTENSION, BUNDLE_EXTENSION, 'museline']);
export const PROJECT_FILE_ACCEPT = PROJECT_EXTENSIONS.map(ext=>'.'+ext).join(',');
const projectSuffix = /\.(teamo|harmonia|museline)$/i;
const bundleSuffix = /\.harmonia$/i;

export function isProjectPath(file) {
  return typeof file==='string' && projectSuffix.test(file);
}
export function isBundlePath(file) {
  return typeof file==='string' && bundleSuffix.test(file);
}
export function projectFilename(title, extension = PROJECT_EXTENSION) {
  const safe = String(title||'作品').replace(projectSuffix,'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/[. ]+$/,'').trim().slice(0,120);
  return (safe||'作品')+'.'+extension;
}
export function bundleFilename(title) {
  return projectFilename(title, BUNDLE_EXTENSION);
}
