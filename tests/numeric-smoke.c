/* E1 smoke test: link OpenBLAS (BLAS + C LAPACK), fftw3, gmp and mpfr with the port's
   flags and check one known result from each. Run under Node; prints PASS/FAIL lines.
   -DWITH_LAPACK adds the LAPACK checks (scripts/numeric-smoke.sh always sets it). */
#include <stdio.h>
#include <math.h>
#include <string.h>
#include <fftw3.h>
#include <gmp.h>
#include <mpfr.h>

/* Fortran-style prototypes, as gretl declares them (no hidden string lengths). */
/* LAPACK subroutines are void; scripts/openblas-void.py makes OpenBLAS agree (E1b). */
void dgesv_(int *n, int *nrhs, double *a, int *lda, int *ipiv, double *b, int *ldb, int *info);
void dsyev_(char *jobz, char *uplo, int *n, double *a, int *lda, double *w,
            double *work, int *lwork, int *info);
void dpotrf_(char *uplo, int *n, double *a, int *lda, int *info);
double ddot_(int *n, double *x, int *incx, double *y, int *incy);

static int fails;
static void check(const char *what, int ok) { printf("%s %s\n", ok ? "PASS" : "FAIL", what); fails += !ok; }

int main(void)
{
    int n = 3, one = 1;
    double x[3] = {1, 2, 3}, y[3] = {4, 5, 6};
    check("ddot", ddot_(&n, x, &one, y, &one) == 32.0);

#ifdef WITH_LAPACK
    /* column-major A = [[2,1,1],[1,3,2],[1,0,0]], b = A*(1,2,3)' */
    int info, ipiv[3], lwork = 64;
    double a[9] = {2, 1, 1, 1, 3, 0, 1, 2, 0}, b[3] = {7, 13, 1};
    dgesv_(&n, &one, a, &n, ipiv, b, &n, &info);
    check("dgesv", info == 0 && fabs(b[0]-1) < 1e-12 && fabs(b[1]-2) < 1e-12 && fabs(b[2]-3) < 1e-12);

    int m = 2;
    double s[4] = {2, 1, 1, 2}, w[2], work[64];
    dsyev_("N", "U", &m, s, &m, w, work, &lwork, &info);
    check("dsyev", info == 0 && fabs(w[0]-1) < 1e-12 && fabs(w[1]-3) < 1e-12);

    double c[4] = {4, 2, 2, 5};   /* Cholesky: L = [[2,0],[1,2]] */
    dpotrf_("L", &m, c, &m, &info);
    check("dpotrf", info == 0 && fabs(c[0]-2) < 1e-12 && fabs(c[1]-1) < 1e-12 && fabs(c[3]-2) < 1e-12);
#endif

    double in[4] = {1, 2, 3, 4};
    fftw_complex out[3];
    fftw_plan p = fftw_plan_dft_r2c_1d(4, in, out, FFTW_ESTIMATE);
    fftw_execute(p); fftw_destroy_plan(p);
    check("fftw", fabs(out[0][0]-10) < 1e-12 && fabs(out[1][0]+2) < 1e-12 && fabs(out[1][1]-2) < 1e-12 && fabs(out[2][0]+2) < 1e-12);

    mpz_t z; mpz_init(z); mpz_fac_ui(z, 25);
    char *zs = mpz_get_str(NULL, 10, z);
    check("gmp", !strcmp(zs, "15511210043330985984000000"));

    mpfr_t pi; mpfr_init2(pi, 256); mpfr_const_pi(pi, MPFR_RNDN);
    char buf[64]; mpfr_snprintf(buf, sizeof buf, "%.40Rf", pi);
    check("mpfr", !strcmp(buf, "3.1415926535897932384626433832795028841972"));

    printf("%s\n", fails ? "numeric smoke test FAILED" : "numeric smoke test passed");
    return fails != 0;
}
