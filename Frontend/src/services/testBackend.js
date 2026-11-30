import { apiRequest } from "./api";

export async function testBackend() {
  try {
    const result = await apiRequest("/YOUR_ACTUAL_GET_ENDPOINT");

    console.log("Backend connected successfully!");
    console.log("Backend response:", result);

    return result;
  } catch (error) {
    console.error("Backend connection failed:", error.message);
    throw error;
  }
}
