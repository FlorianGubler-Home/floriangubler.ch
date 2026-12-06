export function escapeIterations(
  real: number,
  imaginary: number,
  cReal: number,
  cImaginary: number,
  maxIterations: number,
): number {
  let iterations = 0;
  while (iterations < maxIterations && real * real + imaginary * imaginary <= 4) {
    const nextReal = real * real - imaginary * imaginary + cReal;
    imaginary = 2 * real * imaginary + cImaginary;
    real = nextReal;
    iterations++;
  }
  return iterations;
}
