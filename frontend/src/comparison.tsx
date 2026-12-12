// Standalone build for static hosting. No auth, analytics, API or routing.
import { createRoot } from "react-dom/client";
import RunComparisonPage from "./pages/RunComparisonPage";
import "./index.css";

createRoot(document.getElementById("root")!).render(<RunComparisonPage />);
