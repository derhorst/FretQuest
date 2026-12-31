;; Goertzel power for one frequency, over a window of 1024 float samples.
(module
 (memory (export "memory") 1)
 (func (export "power") (param $coef f64) (result f64)
  (local $p i32) (local $a f64) (local $b f64) (local $v f64)
  (loop $sample
   (local.set $v (f64.add (f64.promote_f32 (f32.load (local.get $p)))
      (f64.sub (f64.mul (local.get $coef) (local.get $a)) (local.get $b))))
   (local.set $b (local.get $a))
   (local.set $a (local.get $v))
   (local.set $p (i32.add (local.get $p) (i32.const 4)))
   (br_if $sample (i32.lt_u (local.get $p) (i32.const 4096))))
  (f64.sub (f64.add (f64.mul (local.get $a) (local.get $a)) (f64.mul (local.get $b) (local.get $b)))
     (f64.mul (local.get $coef) (f64.mul (local.get $a) (local.get $b))))))
