import { Navigate } from "react-router-dom";
import { adminPath } from "@/components/home-rank/admin/sections";

/** Endereço antigo: esta parte agora fica dentro do painel. */
export default function AdminCollectorsPage() {
  return <Navigate to={adminPath("registros")} replace />;
}
