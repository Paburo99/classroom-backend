import { and, desc, eq, getTableColumns, ilike, or, sql } from "drizzle-orm";
import express from "express";
import { departments, subjects } from "../db/schema";
import { db } from "../db";

const router = express.Router();

// Get all subjects with optional search, filtering and pagination
router.get('/', async (req, res) => {
    try {
        const { search, department, page = 1, limit = 10 } = req.query;

        const MAX_LIMIT = 100;
        const currentPage = Math.max(1, Number(page) || 1);
        const limitPerPage = Math.min(MAX_LIMIT, Math.max(1, Number(limit) || 10));        const offset = (currentPage - 1) * limitPerPage;

        const filterConditions = [];


        // Helper to escape LIKE special characters
        const escapeLikePattern = (str: string) => str.replace(/[%_]/g, '\\$&');

        // If search query exists, filter by subject name OR subject code
        if (search) {
            const safeSearch = escapeLikePattern(String(search));
            filterConditions.push(
                or(
                    ilike(subjects.name, `%${safeSearch}%`),
                    ilike(subjects.code, `%${safeSearch}%`)
                )
            )
        }

        // If department filter exists, match department name
        if (department) {
            const safeDepartment = escapeLikePattern(String(department));
            filterConditions.push(ilike(departments.name, `%${safeDepartment}%`))
        }

        // Combine all filteres using AND if any exist
        const whereClause = filterConditions.length > 0 ? and(...filterConditions) : undefined;

        const countResult = await db
            .select({ count: sql<number>`count(*)` })
            .from(subjects)
            .leftJoin(departments, eq(subjects.departmentId, departments.id))
            .where(whereClause);

        const totalCount = Number(countResult[0]?.count ?? 0);

        const subjectsList = await db
            .select({
                ...getTableColumns(subjects),
                department: { ...getTableColumns(departments) }
            })
            .from(subjects)
            .leftJoin(departments, eq(subjects.departmentId, departments.id))
            .where(whereClause)
            .orderBy(desc(subjects.createdAt))
            .limit(limitPerPage)
            .offset(offset);

        res.status(200).json({
            data: subjectsList,
            pagination: {
                page: currentPage,
                limit: limitPerPage,
                total: totalCount,
                totalPages: Math.ceil(totalCount / limitPerPage)
            }
        });
    } catch (e) {
        console.error(`GET /subjects error: ${e}`);
        res.status(500).json({ error: 'Failed to get subjects' });
    }
});

export default router;