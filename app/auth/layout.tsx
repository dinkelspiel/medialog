import BaseLayout from "@/components/layouts/base";
import { ReactNode } from "react";
import { Toaster } from "sonner";

// BaseLayout renders <html> and <body> (with the user's theme), like every other route group's layout.
const Layout = async ({ children }: { children: ReactNode }) => {
  return (
    <BaseLayout>
      {children}
      <Toaster />
    </BaseLayout>
  );
};

export default Layout;
