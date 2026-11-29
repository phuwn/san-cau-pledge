import { getPledgeToday } from "../lib/pledge-config";
import PledgePage from "./pledge-page";

export const dynamic = "force-dynamic";

export default function Home() {
  return <PledgePage initialToday={getPledgeToday()} />;
}
