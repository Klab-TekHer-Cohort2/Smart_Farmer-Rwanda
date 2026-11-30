import { apiRequest } from "./api";

// Get all farmers or filter by account status
export async function getFarmers(status = "all") {
  return await apiRequest(`/farmers/?status=${encodeURIComponent(status)}`);
}

// Get one farmer's details
export async function getFarmer(farmerId) {
  return await apiRequest(`/farmers/admin/${encodeURIComponent(farmerId)}`);
}

// Update farmer information
export async function updateFarmer(farmerId, farmerData) {
  return await apiRequest(`/farmers/admin/${encodeURIComponent(farmerId)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      full_name: farmerData.full_name,
      phone_number: farmerData.phone_number,
      preferred_language: farmerData.preferred_language,
    }),
  });
}

// Deactivate a farmer
export async function deactivateFarmer(farmerId) {
  return await apiRequest(
    `/farmers/admin/${encodeURIComponent(farmerId)}/deactivate`,
    {
      method: "PATCH",
    },
  );
}

// Reactivate a farmer
export async function reactivateFarmer(farmerId) {
  return await apiRequest(
    `/farmers/admin/${encodeURIComponent(farmerId)}/reactivate`,
    {
      method: "PATCH",
    },
  );
}
// Admin creates a farmer account
export async function createFarmer(farmerData) {
  return await apiRequest("/farmers/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      full_name: farmerData.full_name,
      phone_number: farmerData.phone_number,
      preferred_language: farmerData.preferred_language,
    }),
  });
}
// ===============================
// ADMIN PARCEL MANAGEMENT
// ===============================

// Get all registered parcels
export async function getAdminParcels() {
  return await apiRequest("/parcels/admin");
}

// Get one parcel's details
export async function getAdminParcel(parcelId) {
  return await apiRequest(
    `/parcels/admin/${encodeURIComponent(parcelId)}`
  );
}

// Get parcels belonging to one farmer
export async function getFarmerParcels(farmerId) {
  return await apiRequest(
    `/parcels/admin/farmer/${encodeURIComponent(farmerId)}`
  );
}

// Create a parcel for a farmer
export async function createAdminParcel(parcelData) {
  return await apiRequest("/parcels/admin", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      upi: parcelData.upi,
      parcel_name: parcelData.parcel_name,
      district: parcelData.district,
      sector: parcelData.sector,
      cell: parcelData.cell,
      village: parcelData.village,
      latitude: parcelData.latitude ?? null,
      longitude: parcelData.longitude ?? null,
      area_hectares: parcelData.area_hectares ?? null,
      farmer_id: parcelData.farmer_id,
    }),
  });
}

// Update an existing parcel
export async function updateAdminParcel(parcelId, parcelData) {
  return await apiRequest(
    `/parcels/admin/${encodeURIComponent(parcelId)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        upi: parcelData.upi,
        parcel_name: parcelData.parcel_name,
        district: parcelData.district,
        sector: parcelData.sector,
        cell: parcelData.cell,
        village: parcelData.village,
        latitude: parcelData.latitude ?? null,
        longitude: parcelData.longitude ?? null,
        area_hectares: parcelData.area_hectares ?? null,
      }),
    }
  );
}

// Delete a parcel
export async function deleteAdminParcel(parcelId) {
  return await apiRequest(
    `/parcels/admin/${encodeURIComponent(parcelId)}`,
    { method: "DELETE" }
  );
}