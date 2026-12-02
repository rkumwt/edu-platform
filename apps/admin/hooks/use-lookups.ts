"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface RoleRow {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  adminCount: number;
}
export interface ExamRow {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
}

export const useRoles = (enabled = true) =>
  useQuery({ queryKey: ["roles"], queryFn: () => api<RoleRow[]>("/admin/roles"), enabled });
export const useExams = () =>
  useQuery({ queryKey: ["admin-exams"], queryFn: () => api<ExamRow[]>("/admin/exams") });
