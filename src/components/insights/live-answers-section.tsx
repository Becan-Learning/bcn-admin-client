"use client";

import { useTranslations } from "next-intl";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { atCapShare, bandKey, bandLabel, formatCount, planChartRows } from "@/lib/insights/format";
import { CAP_BANDS, type PlanRow } from "@/lib/insights/types";
import { LocalizedName } from "./localized-name";

// A light-to-dark ramp of the theme's `--chart-3`, then the destructive color for Students at their
// cap. Mixed with transparency, so it reads on a light and a dark card alike. The 0% band starts at
// 30% so it stays visible on a dark card.
const BAND_COLORS = [
  "color-mix(in oklab, var(--chart-3) 30%, transparent)",
  "color-mix(in oklab, var(--chart-3) 45%, transparent)",
  "color-mix(in oklab, var(--chart-3) 60%, transparent)",
  "color-mix(in oklab, var(--chart-3) 75%, transparent)",
  "color-mix(in oklab, var(--chart-3) 90%, transparent)",
  "var(--destructive)",
] as const;

const CONFIG: ChartConfig = Object.fromEntries(
  CAP_BANDS.map((band, index) => [bandKey(index), { label: bandLabel(band), color: BAND_COLORS[index] }]),
);

// How much of their Live answer cap Students use, per Plan: Free counts the current Period, a paid Plan the whole
// term. It ignores the selected range, and says so.
export function LiveAnswersSection({ plans }: { plans: PlanRow[] }) {
  const t = useTranslations("Insights.liveAnswers");
  const rows = planChartRows(plans);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("note")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6 px-2 sm:px-(--card-spacing)">
        {plans.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("plan")}</TableHead>
                  <TableHead className="text-end">{t("cap")}</TableHead>
                  <TableHead className="text-end">{t("students")}</TableHead>
                  <TableHead className="text-end">{t("atCap")}</TableHead>
                  <TableHead className="text-end">{t("atCapShare")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((plan) => (
                  <TableRow key={plan.id}>
                    <TableCell className="whitespace-normal">
                      <LocalizedName name={plan.name} />
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {plan.cap === null
                        ? t("unlimited")
                        : t(plan.resetsEachPeriod ? "capPerPeriod" : "capPerTerm", { cap: formatCount(plan.cap) })}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">{formatCount(plan.students)}</TableCell>
                    <TableCell className="text-end tabular-nums">{formatCount(plan.atCap)}</TableCell>
                    <TableCell className="text-end tabular-nums">
                      {atCapShare(plan) === null ? t("noShare") : `${atCapShare(plan)}%`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">{t("bandsTitle")}</h3>
              <p className="text-sm text-muted-foreground">{t("bandsDescription")}</p>
              <ChartContainer
                config={CONFIG}
                className="aspect-auto w-full"
                style={{ height: 96 + rows.length * 44 }}
              >
                <BarChart data={rows} layout="vertical" stackOffset="expand" accessibilityLayer>
                  <CartesianGrid horizontal={false} />
                  <YAxis dataKey="plan" type="category" width={72} tickLine={false} axisLine={false} />
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value: number) => `${Math.round(value * 100)}%`}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  {CAP_BANDS.map((band, index) => (
                    <Bar key={band} dataKey={bandKey(index)} stackId="bands" fill={`var(--color-${bandKey(index)})`} />
                  ))}
                </BarChart>
              </ChartContainer>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
