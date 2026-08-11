import { Route, Routes } from "react-router-dom";
import HomePage from "./pages/HomePage";
import ProjectWorkspacePage from "./pages/ProjectWorkspacePage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/projects/:projectId" element={<ProjectWorkspacePage />} />
    </Routes>
  );
}
