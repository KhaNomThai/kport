import { AuthForm } from "../login/login-form";

export default function SignUpPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div>
        <h1 className="text-2xl font-semibold">Create your KPort account</h1>
        <p className="text-muted mt-1 text-sm">
          No email needed. You can link one later in Account.
        </p>
      </div>
      <AuthForm mode="signup" />
    </main>
  );
}
