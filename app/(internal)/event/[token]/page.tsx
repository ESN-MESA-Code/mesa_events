import AttendancePage from "@/components/attendance/AttendancePage";
import { attendanceFormTexts } from "@/lib/legalContent";
import { appreciationEnabled } from "@/lib/features";

// The public attendance form participants open from the QR code. The
// participation terms and data processing texts come from legal/ (rendered
// here, on the server). With participant feedback on (`appreciation`), the
// browser's attendee key goes with each sign-in and the notice says so.
export default async function EventPage() {
  return <AttendancePage texts={attendanceFormTexts({ attendeeKey: await appreciationEnabled() })} />;
}
