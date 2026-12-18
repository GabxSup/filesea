export async function pastePaths(paths, action, destination, invoke) {
  let success = 0;
  const errors = [];
  const remaining = [];

  for (const path of paths) {
    if (path === destination || destination.startsWith(`${path.replace(/\/+$/, '')}/`)) {
      errors.push({ path, reason: 'no se puede pegar dentro de sí mismo' });
      remaining.push(path);
      continue;
    }

    try {
      if (action === 'cut') {
        await invoke('move_entry', { src: path, destDir: destination });
      } else {
        await invoke('copy_entry', { src: path, destDir: destination });
      }
      success++;
    } catch (error) {
      errors.push({ path, reason: error?.message || String(error) });
      remaining.push(path);
    }
  }

  return { success, errors, remaining };
}
