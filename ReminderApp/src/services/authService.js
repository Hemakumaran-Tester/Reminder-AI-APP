import API from "./api";

export const sendOtp = (data) => API.post("/auth/send-otp", data);
export const verifyOtp = (data) => API.post("/auth/verify-otp", data);
export const checkMobile = (mobile) =>
  API.get(`/auth/check-mobile/${mobile}`);
export const verifyToken = () => API.get("/auth/verify-token");
export const updateFcmToken = (fcmToken) => API.post("/auth/update-fcm", { fcmToken });
export const clearFcmToken = () => API.post("/auth/clear-fcm");