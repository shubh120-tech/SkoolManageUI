import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { authApi } from "../lib/api";
import { getApiErrorMessage } from "../lib/utils";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const from = location.state?.from?.pathname || "/dashboard";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await authApi.login(formData);

      if (response.success) {
        const inner =
          response.data?.data ??
          response.data?.Data ??
          response.data;

        const accessToken = inner?.accessToken ?? inner?.AccessToken;
        const refreshToken = inner?.refreshToken ?? inner?.RefreshToken;
        const role = inner?.role ?? inner?.Role;
        const permissions =
          inner?.permissions ?? inner?.Permissions;

        login(accessToken, refreshToken, role, permissions);

        toast.success(response.message || "Login successful!");
        navigate(from, { replace: true });
      } else {
        toast.error(getApiErrorMessage(response, "Login failed"));
      }
    } catch (error) {
      const msg = error?.response?.data;
      toast.error(
        msg && typeof msg === "object"
          ? getApiErrorMessage(msg, "Login failed")
          : "Login failed"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">

      {/* LEFT HERO (Desktop Only) */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 text-white">
        <div className="flex flex-col justify-center p-16">
          <h1 className="text-5xl font-bold mb-4">SkoolManage</h1>
          <p className="text-lg opacity-90">
            Smart School ERP System
          </p>
          <p className="mt-4 text-sm opacity-80">
            Manage academics, fees, attendance, and reports — all in one place.
          </p>
        </div>
      </div>

      {/* RIGHT LOGIN */}
      <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 p-4">

        <div className="w-full max-w-md backdrop-blur-xl bg-white/10 border border-white/20 rounded-3xl shadow-2xl p-6 sm:p-8 text-white">

          {/* Mobile Title */}
          <div className="lg:hidden text-center mb-6">
            <h1 className="text-2xl font-bold">SkoolManage</h1>
            <p className="text-sm text-white/70">
              School Management System
            </p>
          </div>

          {/* Heading */}
          <div className="mb-6 text-center lg:text-left">
            <h2 className="text-2xl font-bold">Welcome Back 👋</h2>
            <p className="text-sm text-white/70">
              Login to your account
            </p>
          </div>

          {/* FORM */}
          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Email */}
            <div className="relative">
              <Input
                type="email"
                name="email"
                placeholder=" "
                value={formData.email}
                onChange={handleChange}
                required
                disabled={loading}
                className="peer h-12 bg-white/20 border-white/30 text-white placeholder-transparent focus:ring-2 focus:ring-white"
              />
              <Label className="absolute left-3 top-3 text-white/70 text-sm transition-all 
                peer-placeholder-shown:top-3 
                peer-focus:-top-2 peer-focus:text-xs 
                -top-2 text-xs">
                Email
              </Label>
            </div>

            {/* Password */}
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder=" "
                value={formData.password}
                onChange={handleChange}
                required
                disabled={loading}
                className="peer h-12 bg-white/20 border-white/30 text-white placeholder-transparent focus:ring-2 focus:ring-white"
              />
              <Label className="absolute left-3 top-3 text-white/70 text-sm transition-all 
                peer-placeholder-shown:top-3 
                peer-focus:-top-2 peer-focus:text-xs 
                -top-2 text-xs">
                Password
              </Label>

              {/* Show/Hide */}
              <span
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 cursor-pointer text-white/70"
              >
                {showPassword ? "🙈" : "👁"}
              </span>
            </div>

            {/* Button */}
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-12 text-base font-semibold bg-white text-purple-600 hover:bg-gray-100 transition-all shadow-lg"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign In"
              )}
            </Button>
          </form>

          {/* Forgot */}


        </div>
      </div>
    </div>
  );
};

export default LoginPage;