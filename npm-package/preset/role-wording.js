/**
 * Append the specialist role profile to the host tool's own description,
 * preserving the host's native lifecycle wording, parameters, guidance, and
 * output renderer untouched across DSH versions.
 */
export function patchRoleTool(tool, options) {
  if (!tool || tool.name !== options?.toolName) return tool;
  const profile = typeof options.description === 'string' ? options.description.trim() : '';
  if (profile.length === 0) return tool;
  const base = typeof tool.description === 'string' ? tool.description.trim() : '';
  const suffix = 'Role profile: ' + profile;
  if (base.includes(suffix)) return tool;
  const description = base.length > 0 ? base + ' ' + suffix : profile;
  return { ...tool, description };
}
