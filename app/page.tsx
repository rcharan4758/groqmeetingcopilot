import MeetingCopilot from "@/components/MeetingCopilot";
import SignIn from "@/components/SignIn";
import { isAuthorized } from "@/lib/auth";
import { DEFAULT_PROFILE_CONTEXT } from "@/lib/profile";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (!(await isAuthorized())) {
    const params = await searchParams;
    return <SignIn configured={Boolean(process.env.APP_PASSWORD)} expired={params.expired === "1"} />;
  }
  return <MeetingCopilot defaultProfile={DEFAULT_PROFILE_CONTEXT} />;
}
