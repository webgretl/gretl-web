/* CI baseline (chunk S3): proves the toolchain builds with the GIMP port's flags
 * (wasm exceptions, wasm longjmp, SIMD) and the result runs in Node. */
#include <setjmp.h>
#include <stdio.h>
#include <wasm_simd128.h>

static jmp_buf env;

static void jump_back(void) { longjmp(env, 42); }

int main(void)
{
    v128_t v = wasm_i32x4_add(wasm_i32x4_splat(20), wasm_i32x4_splat(22));
    int simd = wasm_i32x4_extract_lane(v, 0);
    int jmp = setjmp(env);

    if (jmp == 0) {
        jump_back();
    }
    printf("hello from gretl-web: simd=%d longjmp=%d\n", simd, jmp);
    return (simd == 42 && jmp == 42) ? 0 : 1;
}
