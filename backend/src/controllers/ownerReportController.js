import { getOwnerReportsService } from "../services/ownerReportService.js";

const csvValue = (value) => {
    let text = String(value ?? "");
    if (typeof value === "string" && /^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
};

export const getMyReports = async (req, res) => {
    try {
        const data = await getOwnerReportsService(req.user.user_id, req.query);
        return res.status(200).json({ success: true, data });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Unable to load reports."
        });
    }
};

export const exportMyReports = async (req, res) => {
    try {
        const reports = await getOwnerReportsService(req.user.user_id, req.query);
        const rows = [
            ["Metric", "Value"],
            ["Total orders", reports.summary.total_orders],
            ["Completed orders", reports.summary.completed_orders],
            ["Pending orders", reports.summary.pending_orders],
            ["Cancelled orders", reports.summary.cancelled_orders],
            ["Completed revenue", reports.summary.total_revenue],
            ["Average order value", reports.summary.average_order_value],
            [],
            ["Daily trend", "Orders", "Completed revenue"],
            ...reports.dailySales.map((row) => [row.period, row.orders, row.revenue]),
            [],
            ["Best-selling product", "Quantity sold", "Completed revenue"],
            ...reports.productPerformance.map((row) => [
                row.product_name,
                row.quantity,
                row.revenue
            ])
        ];
        const csv = rows.map((row) => row.map(csvValue).join(",")).join("\r\n");
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", "attachment; filename=\"shop-owner-report.csv\"");
        return res.status(200).send(csv);
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Unable to export reports."
        });
    }
};
