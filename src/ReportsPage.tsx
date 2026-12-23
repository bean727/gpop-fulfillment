import { useState } from "react";
import WeeklyReports from "./WeeklyReports";
import ReportBreakdown from "./SalesBreakdownPanel";
import { startOfWeek, centralDay } from "./weeklySales";
import type { Row } from "./domain";
export default function ReportsPage(props: {
  orders: Row[];
  items: Row[];
  people: Row[];
  productName: (id: string) => string;
}) {
  const [week, setWeek] = useState(() => startOfWeek(centralDay()));
  return (
    <>
      <WeeklyReports onWeekChange={setWeek} />
      <ReportBreakdown week={week} {...props} />
    </>
  );
}
