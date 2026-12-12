import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/layout/Layout";
import { LinkButton } from "./components/ui/Button";
import { EmptyState } from "./components/ui/primitives";
import AIAnalysis from "./pages/AIAnalysis";
import Dashboard from "./pages/Dashboard";
import PatientDetail from "./pages/PatientDetail";
import PatientForm from "./pages/PatientForm";
import Patients from "./pages/Patients";
import Settings from "./pages/Settings";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="patients" element={<Patients />} />
        <Route path="patients/new" element={<PatientForm />} />
        <Route path="patients/:id" element={<PatientDetail />} />
        <Route path="patients/:id/edit" element={<PatientForm />} />
        <Route path="analysis" element={<AIAnalysis />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<EmptyState icon="search" title="Page not found" text="The page you are looking for does not exist." action={<LinkButton to="/">Back to dashboard</LinkButton>} />} />
      </Route>
    </Routes>
  );
}
