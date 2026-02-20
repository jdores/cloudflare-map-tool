/**
 * CSV template generation for prospect locations.
 */

const TEMPLATE_HEADER = 'city,state,country,lat,lon';

const TEMPLATE_EXAMPLES = `Lisbon,,Portugal,,
,,Brazil,,
,,,38.7223,-9.1393
New York,New York,United States,,
`;

export function generateCsvTemplate(): string {
  return TEMPLATE_HEADER + '\n' + TEMPLATE_EXAMPLES;
}
