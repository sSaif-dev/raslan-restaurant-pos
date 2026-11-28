export function StatsCard({ title, value, icon: Icon, trend, color = "primary" }) {
  const colors = {
    primary: "bg-primary/20 text-primary",
    secondary: "bg-secondary/20 text-secondary",
    success: "bg-success/20 text-success",
    warning: "bg-warning/20 text-warning",
    danger: "bg-danger/20 text-danger",
    info: "bg-info/20 text-info",
  }

  return (
    <div className="card card-hover">
      <div className="flex items-start justify-between gap-3 min-w-0">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-foreground mb-1 break-words">{title}</p>
          <p className="text-2xl font-bold text-foreground break-words">{value}</p>
          {trend && (
            <p className={`text-xs mt-1 break-words ${trend > 0 ? "text-success" : "text-danger"}`}>
              {trend > 0 ? "+" : ""}
              {trend}% من الوردية السابقة
            </p>
          )}
        </div>
        <div className={`p-3 rounded-xl shrink-0 ${colors[color]}`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </div>
  )
}







