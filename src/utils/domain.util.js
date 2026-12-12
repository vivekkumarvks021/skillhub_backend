const normalizeDomain = (website) => {
  if (typeof website !== "string" || !website.trim()) {
    throw new Error("Company website is required");
  }

  let normalizedWebsite = website.trim();

  // Add protocol if missing
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(normalizedWebsite)) {
    normalizedWebsite = `https://${normalizedWebsite}`;
  }

  let parsedUrl;

  try {
    parsedUrl = new URL(normalizedWebsite);
  } catch {
    throw new Error("Invalid company website");
  }

  // Allow only HTTP and HTTPS protocols
  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("Invalid company website protocol");
  }

  // Prevent URLs containing credentials
  if (parsedUrl.username || parsedUrl.password) {
    throw new Error("Invalid company website");
  }

  // Extract and normalize domain
  const domain = parsedUrl.hostname
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/\.$/, "");

  // Validate domain format
  const domainPattern =
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

  if (!domainPattern.test(domain) || domain.length > 253) {
    throw new Error("Invalid company domain");
  }

  return domain;
};

module.exports = {
  normalizeDomain,
};
