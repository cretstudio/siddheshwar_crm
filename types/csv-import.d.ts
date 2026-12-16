declare module 'csv-parse/sync' {
  export function parse<T = any>(
    input: string | Buffer,
    options?: {
      columns?: boolean | string[] | ((record: any) => string[]);
      skip_empty_lines?: boolean;
      trim?: boolean;
      delimiter?: string;
      quote?: string | boolean | null;
      escape?: string;
      ltrim?: boolean;
      rtrim?: boolean;
      skip_records_with_error?: boolean;
      skip_records_with_empty_values?: boolean;
    }
  ): T[];
}
