/**
 * GET /api/template — Return the CSV template file as a download.
 */

import { generateCsvTemplate } from '../utils/csv';

export async function handleGetTemplate(): Promise<Response> {
  const csvContent = generateCsvTemplate();

  return new Response(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': 'attachment; filename="customer-locations.csv"',
    },
  });
}
