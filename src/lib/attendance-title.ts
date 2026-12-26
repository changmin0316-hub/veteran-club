import { z } from "zod";

export const attendanceTitle = z.string().trim().max(50).regex(/^[^\u0000-\u001f\u007f]*$/);
