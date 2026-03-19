export const validateNumeric = (value: string): boolean => {
  if (!value) return true;
  const numericRegex = /^-?\d*\.?\d+$/;
  return numericRegex.test(value);
};

export const isNumericDataType = (dataType: string): boolean => {
  return dataType.toLowerCase() === 'numerico';
};
