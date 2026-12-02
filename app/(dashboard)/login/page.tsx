"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {loadAuthIdentity} from "@/lib/auth-identity";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Eye, EyeOff } from "lucide-react";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(data: LoginValues) {
    setIsLoading(true);
    setError(null);

    try {
    const supabase = createClient();
    if (!supabase) {
      setError("Authentication is not configured.");
      setIsLoading(false);
      return;
    }

    const { error: authError } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    if (authError) {
      setError("Invalid email or password.");
      setIsLoading(false);
      return;
    }

    // Fetch role to redirect correctly
    const identity=await loadAuthIdentity(supabase);
    if(identity.error||!identity.user||!identity.profile)throw Error('Your sign-in could not be verified. Please retry.');
    const {profile}=identity;
    if(profile.suspended)throw Error('This account is unavailable. Contact the MD/Owner.');
    if (window.location.hostname.toLowerCase().startsWith("leads.")) {
      if (profile.role !== "admin") {
        setError("Sign in with your CEO account to open this dashboard.");
        return;
      }
      window.location.replace("/dashboard");
      return;
    }
    {
      if(profile&&['farm_vet','farm_accountant'].includes(profile.role)){
        router.push('/farm-support');
      } else if (profile?.role === "procurement_manager") {
        router.push("/procurement");
      } else if (profile?.role === "manager") {
        window.location.href = "https://farm.primefieldagric.com";
      } else if (profile?.role === "property_manager") {
        router.push("/property");
      } else if (profile?.role === "content_manager") {
        router.push("/content");
      } else {
        router.push("/dashboard");
      }
    }

    router.refresh();
    }catch{setError("Sign-in could not be completed. Check your connection and retry. Reference: LOGIN_UNAVAILABLE");}
    finally{setIsLoading(false);}
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="w-full max-w-sm space-y-6 rounded-xl border bg-white p-8 shadow-lg">
        <div className="text-center">
          <h1 className="font-heading text-2xl font-bold text-gray-900">
            Ultra<span className="text-primary">Tidy</span>
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Sign in to your dashboard
          </p>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                autoComplete="current-password"
                className="pr-10"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive text-center">{error}</p>
          )}

          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              "Sign In"
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
