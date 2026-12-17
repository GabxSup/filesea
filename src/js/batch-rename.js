export function computeBatchName(entry, index, total, options = {}) {
  const {
    find = '',
    replace = '',
    prefix = '',
    suffix = '',
    useRegex = false,
    numbering = false,
  } = options;

  const original = entry.name || '';
  const dot = !entry.is_dir ? original.lastIndexOf('.') : -1;
  const hasExt = dot > 0;
  let stem = hasExt ? original.slice(0, dot) : original;
  const ext = hasExt ? original.slice(dot) : '';

  if (find) {
    if (useRegex) {
      const regex = new RegExp(find, 'g');
      stem = stem.replace(regex, replace);
    } else {
      stem = stem.split(find).join(replace);
    }
  }

  const width = Math.max(2, String(total).length);
  const seq = numbering ? `-${String(index + 1).padStart(width, '0')}` : '';
  return `${prefix}${stem}${suffix}${seq}${ext}`;
}
