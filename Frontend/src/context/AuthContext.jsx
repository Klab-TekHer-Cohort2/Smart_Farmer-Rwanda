import { createContext, useContext, useState } from "react";
import { apiRequest } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Restore logged-in user after refreshing the page
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem("agrinova_user");
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  // Restore registered farmers
  const [farmers, setFarmers] = useState(() => {
    try {
      const savedFarmers = localStorage.getItem("agrinova_farmers");
      return savedFarmers ? JSON.parse(savedFarmers) : [];
    } catch {
      return [];
    }
  });

  // Save authenticated user
  function saveUser(userData, accessToken) {
    localStorage.setItem("agrinova_access_token", accessToken);
    localStorage.setItem("agrinova_user", JSON.stringify(userData));
    setUser(userData);
  }

  // Register a new farmer
  async function register(farmerData) {
    try {
      const response = await apiRequest("/farmers/self-register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_name: farmerData.name.trim(),
          phone_number: farmerData.phone.trim(),
          preferred_language: farmerData.language || "rw",
        }),
      });

      return {
        success: true,
        farmer: response,
        message: "Registration successful. Please verify your phone number.",
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
      };
    }
  }

  // Send OTP
  async function sendOtp(phoneNumber) {
    try {
      const response = await apiRequest("/farmers/send-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone_number: phoneNumber,
        }),
      });

      return {
        success: true,
        response,
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
      };
    }
  }

  // Login administrator or farmer
  async function login(identifier, password) {
    const enteredIdentifier = identifier.trim();

    // ADMIN LOGIN
    // An email address identifies an administrator login attempt.
    if (enteredIdentifier.includes("@")) {
      try {
        const response = await apiRequest("/admin/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: enteredIdentifier.toLowerCase(),
            password,
          }),
        });

        const adminData = response?.admin;
        const accessToken = response?.access_token;

        if (!adminData || !accessToken) {
          throw new Error("Invalid administrator login response.");
        }

        if (!adminData.is_active) {
          throw new Error("This administrator account is inactive.");
        }

        const loggedInAdmin = {
          id: adminData.admin_id,
          adminId: adminData.admin_id,
          name: adminData.full_name,
          email: adminData.email,
          isActive: adminData.is_active,
          role: "admin",
        };

        saveUser(loggedInAdmin, accessToken);

        return {
          success: true,
          role: "admin",
          backendResponse: response,
        };
      } catch (error) {
        return {
          success: false,
          message: error.message || "Administrator login failed.",
        };
      }
    }

    // FARMER LOGIN
    try {
      const response = await apiRequest("/farmers/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone_number: enteredIdentifier,
          pin: password,
        }),
      });

      const farmerData = response?.data;
      const accessToken = response?.access_token;

      if (!farmerData || !accessToken) {
        throw new Error("Invalid farmer login response from backend.");
      }

      const loggedInFarmer = {
        id: farmerData.farmer_id,
        farmerId: farmerData.farmer_id,
        name: farmerData.full_name,
        phone: farmerData.phone_number,
        preferredLanguage: farmerData.preferred_language,
        phoneVerified: farmerData.phone_verified,
        isActive: farmerData.is_active,
        role: "farmer",
      };

      saveUser(loggedInFarmer, accessToken);

      return {
        success: true,
        role: "farmer",
        backendResponse: response,
      };
    } catch (error) {
      return {
        success: false,
        message: error.message || "Farmer login failed.",
      };
    }
  }

  // Logout
  async function logout() {
    try {
      // Ask the backend to invalidate the current session/token.
      if (localStorage.getItem("agrinova_access_token")) {
        await apiRequest("/auth/logout", {
          method: "POST",
        });
      }
    } catch (error) {
      console.error("Backend logout error:", error);
    } finally {
      // Always clear the local session, even if the API request fails.
      setUser(null);
      localStorage.removeItem("agrinova_user");
      localStorage.removeItem("agrinova_access_token");
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        farmers,
        setFarmers,
        register,
        sendOtp,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Custom hook to access authentication
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }

  return context;
}
