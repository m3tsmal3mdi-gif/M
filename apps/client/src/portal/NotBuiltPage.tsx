import { navItems, type NavItem } from "./navigation";
import { PortalPage } from "./PortalPage";

/**
 * A navigation item whose page is not built yet: its title and «لا توجد بيانات» (article 33),
 * never invented content. The task that builds the page replaces its route file.
 */
export function NotBuiltPage({ item }: { item: NavItem["key"] }) {
  const label = navItems.find((entry) => entry.key === item)?.label ?? "";
  return <PortalPage title={label} status="empty" />;
}
