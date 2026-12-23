import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Servers from "./pages/Servers";
import Pipelines from "./pages/Pipelines";
import Containers from "./pages/Containers";
import Firewall from "./pages/Firewall";
import Monitoring from "./pages/Monitoring";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/servers" element={<Servers />} />
        <Route path="/pipelines" element={<Pipelines />} />
        <Route path="/containers" element={<Containers />} />
        <Route path="/firewall" element={<Firewall />} />
        <Route path="/monitoring" element={<Monitoring />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
