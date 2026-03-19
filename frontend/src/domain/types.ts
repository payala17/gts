export interface Analyte {
  loinc: string;
  name: string;
  data_type: string;
  unit?: string;
}

export interface Practice {
  id: string;
  practice_name: string;
  analytes: Analyte[];
}

export interface AnalyteResult {
  loinc: string;
  analyte: string;
  value?: string;
  unit?: string;
}

export interface LabResult {
  request_id: string;
  practice: string;
  results: AnalyteResult[];
}

export interface FormData {
  [loinc: string]: string;
}

export interface CntRequest {
  id: number;
  origin: string;
  recurrence: number;
  requester: string;
  proposed_term: string;
  change_type: string;
  priority: string;
  sent_date: string;
  target_edition: string;
  status: string;
}
