"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { InputText } from "primereact/inputtext";
import { Password } from "primereact/password";
import { Button } from "primereact/button";
import Link from "@/components/common/Link";
import SocialLoginButtons from "./SocialLoginButtons";
import type { SocialLoginOption } from "@/hooks/fetchSettings";
import { SettingsType } from "@/lib/types";

import { useRouter } from "@/lib/navigation";
import Cookies from "js-cookie";
import { useAuthHook } from "@/hooks/auth/apiAuth";
import CircleLogo from "@/global/CircleLogo";

const registerSchema = z
  .object({
    name: z.string().min(2, "يجب أن يكون الاسم مكونًا من حرفين على الأقل"),
    email: z.string().email("عنوان البريد الإلكتروني غير صالح"),
    phone: z.string().min(11, "يجب أن يكون رقم الهاتف مكونًا من 11 رقمًا"),
    password: z
      .string()
      .min(6, "يجب أن تكون كلمة المرور مكونة من 6 أحرف على الأقل"),
    confirmPassword: z
      .string()
      .min(6, "يجب أن تكون كلمة المرور مكونة من 6 أحرف على الأقل"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "كلمات المرور غير متطابقة",
    path: ["confirmPassword"],
  });

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterForm({
  initSettings,
  onSwitchToLogin,
  onSuccess,
  onNeedVerify,
  socialLogin,
}: {
  initSettings: SettingsType;
  /** The store's Google / Facebook buttons (pages pass them; dialogs read window.__CT_STORE__). */
  socialLogin?: SocialLoginOption[];
  onSwitchToLogin?: () => void;
  onSuccess?: () => void;
  /** Called after successful registration — dialog mode, shows verify screen */
  onNeedVerify?: (email: string) => void;
}) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    // watch,
    setValue,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const { loading, register: registerUser } = useAuthHook();
  const onSubmit = async (inputs: any) => {
    await registerUser(inputs, onSuccess, onNeedVerify);
  };

  const token = Cookies.get("app_token");
  if (token) {
    router.push("/");
  }
  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="ct-in ct-auth my-8 w-[350px] max-w-full space-y-6"
      dir="rtl"
    >
      <div className="flex w-full flex-col items-center justify-center gap-2 text-center">
        {initSettings?.logo && (
          <CircleLogo src={initSettings?.logo} className="mr-2" />

        )}
        <div className="mb-4 mt-8 flex w-full flex-col items-center justify-center gap-3 text-black">
          <div className="flex w-full items-center justify-center gap-1">
            <span> مرحبًا بك في </span>
            <h4 className="text-[15px] font-semibold text-[var(--main-color)]">
              {initSettings?.name ? initSettings?.name : ""}
            </h4>
          </div>
          يرجى تسجيل الدخول لإجراء الطلب
        </div>
      </div>
      {/* Continue with Google / Facebook (full e-commerce plans; hidden when the store has none) */}
      <SocialLoginButtons options={socialLogin} />
      <div className="space-y-4">
        <div>
          <label
            htmlFor="name"
            className="mb-3 block text-sm font-medium text-black"
          >
            الاسم الكامل
          </label>
          <div className="mt-1">
            <InputText
              id="name"
              autoComplete="name"
              {...register("name")}
              className="ct-in-field w-full rounded-md border border-gray-400 px-2 py-3"
            />
            {errors.name && (
              <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">{errors.name.message}</p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="email"
            className="mb-3 block text-sm font-medium text-black"
          >
            البريد الإلكتروني
          </label>
          <div className="mt-1">
            <InputText
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              {...register("email")}
              className="ct-in-field w-full rounded-md border border-gray-400 px-2 py-3"
            />
            {errors.email && (
              <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">
                {errors.email.message}
              </p>
            )}
          </div>
        </div>
        <div>
          <label
            htmlFor="phone"
            className="mb-3 block text-sm font-medium text-black"
          >
            رقم الهاتف
          </label>
          <div className="mt-1">
            <InputText
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              {...register("phone")}
              className="ct-in-field w-full rounded-md border border-gray-400 px-2 py-3"
            />
            {errors.phone && (
              <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">
                {errors.phone.message}
              </p>
            )}
          </div>
        </div>
        <div>
          <label
            htmlFor="password"
            className="mb-3 block text-sm font-medium text-black"
          >
            كلمة المرور
          </label>
          <div className="mt-1">
            <Password
              id="password"
              {...register("password")}
              name="password"
              onChange={(e) =>
                setValue("password", e.target.value && e.target.value)
              }
              inputRef={register("password").ref}
              ptOptions={{ mergeSections: true, mergeProps: true }}
              toggleMask
              feedback={false}
              autoComplete="new-password"
              className="ct-in-pass password flex w-full items-center justify-stretch"
              inputClassName="w-full px-2 py-3 rounded-md border border-gray-400 min-w-full rounded-md border border-gray-400"
            />

            {errors.password && (
              <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">
                {errors.password.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="mb-3 block text-sm font-medium text-black"
          >
            تأكيد كلمة المرور
          </label>
          <div className="mt-1">
            <Password
              id="confirmPassword"
              {...register("confirmPassword")}
              name="confirmPassword"
              inputRef={register("confirmPassword").ref}
              toggleMask
              onChange={(e) => setValue("confirmPassword", e.target.value)}
              feedback={false}
              autoComplete="new-password"
              className="ct-in-pass password w-full"
              inputClassName="w-full px-2 py-3 rounded-md border border-gray-400 min-w-full rounded-md border border-gray-400"
            />
            {errors.confirmPassword && (
              <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>
        </div>
      </div>

      <div>
        <Button
          type="submit"
          label="إنشاء حساب"
          className="ct-in-btn w-full bg-[var(--main-color)] py-4 text-white"
          loading={loading}
          disabled={loading}
        />
      </div>

      <div className="ct-auth__links text-center">
        <div className="flex w-full justify-center gap-1 text-sm text-black">
          <span> هل لديك حساب بالفعل ؟</span>
          {onSwitchToLogin ? (
            <button
              type="button"
              onClick={onSwitchToLogin}
              className="text-[var(--main-color)] hover:underline"
            >
              تسجيل الدخول
            </button>
          ) : (
            <Link href="/auth/login" className="text-[var(--main-color)]">
              تسجيل الدخول
            </Link>
          )}
        </div>
      </div>
    </form>
  );
}
