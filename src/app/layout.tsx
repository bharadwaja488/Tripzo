import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import Header from "@/components/Header";
export const metadata = {
  title: "Tripzo — Pick. Plan. Go.",
  description:
    "Plan a personalized trip, explore daily activities and track your travel budget.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        {children}
        <footer>
          <div className="wrap flex flex-wrap justify-between gap-4">
            <strong>Tripzo · Pick. Plan. Go.</strong>
            <a href="/plan/">Plan a trip</a>
            <a href="/trips/">My trips</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
