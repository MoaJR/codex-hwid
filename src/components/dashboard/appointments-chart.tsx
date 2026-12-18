"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface AppointmentChartDay {
  day: string;
  label: string;
  presencial: number;
  online: number;
}

/**
 * Gráfico de barras empilhadas das consultas confirmadas nos próximos 7 dias.
 * Cores exclusivamente por tokens oficiais; dados calculados no servidor para
 * evitar divergência de hidratação por data/locale.
 */
export function AppointmentsChart({ data }: { data: AppointmentChartDay[] }) {
  const hasData = data.some((item) => item.presencial + item.online > 0);

  if (!hasData) {
    return (
      <p className="muted">Sem consultas confirmadas nos próximos 7 dias.</p>
    );
  }

  return (
    <div
      className="panel-chart"
      role="img"
      aria-label="Consultas confirmadas nos próximos 7 dias, separadas entre presencial e telemedicina"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: "var(--color-muted)" }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 12, fill: "var(--color-muted)" }}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <Tooltip
            contentStyle={{
              background: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              borderRadius: "12px",
              fontSize: "12px",
              color: "var(--color-ink)",
            }}
            labelStyle={{ color: "var(--brand-deep)", fontWeight: 700 }}
          />
          <Legend wrapperStyle={{ fontSize: "12px", color: "var(--color-muted)" }} />
          <Bar
            dataKey="presencial"
            name="Presencial"
            stackId="modality"
            fill="var(--brand-primary)"
            radius={[6, 6, 0, 0]}
          />
          <Bar
            dataKey="online"
            name="Telemedicina"
            stackId="modality"
            fill="var(--brand-light)"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
