/** Link between the client form and its preview tab (same browser, same origin). */
export const previewChannelName = (id) => `saga-client-preview:${id}`;

/**
 * What the preview tab is allowed to know: branding and page access only.
 * The admin's email, username and password are never sent.
 */
export const buildPreview = (form, { pages = [], themeColor = null, baseDomain }) => ({
  title: form.title.trim(),
  description: form.description.trim(),
  logo: form.logo || '',
  host: form.subdomain.trim() ? `${form.subdomain.trim().toLowerCase()}.${baseDomain}` : '',
  adminName: form.full_name.trim(),
  pages: pages.filter((p) => form.allowed_pages.includes(p.path)),
  themeColor,
});
