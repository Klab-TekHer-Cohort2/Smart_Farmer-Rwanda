const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

export async function apiRequest(endpoint, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("Backend URL is missing. Check your .env file.");
  }

  const url = `${API_BASE_URL.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;

  // Get the saved administrator or farmer access token
  const token = localStorage.getItem("agrinova_access_token");

  // Prepare request headers
  const headers = {
    ...options.headers,
  };

  // Attach token when available
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = response.headers.get("content-type");

  const data = contentType?.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      typeof data === "object" ? data?.detail || data?.message : data;

    throw new Error(message || `Request failed: ${response.status}`);
  }

  return data;
}
