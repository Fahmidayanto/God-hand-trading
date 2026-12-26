import { Navigate, redirect } from "react-router";

export function clientLoader() {
  return redirect("/mt5");
}

export default function RedirectToHome() {
  return <Navigate to="/mt5" replace />;
}
