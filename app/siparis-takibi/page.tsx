"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

const stages = [
  { title: "Onay", description: "Ödemeniz ve siparişiniz kontrol edilir", icon: "✓" },
  { title: "Hazırlanıyor", description: "Parçanız depoda paketlenir", icon: "▣" },
  { title: "Kargoda", description: "Takip numarası burada görünür", icon: "↗" },
  { title: "Teslim edildi", description: "Parçanız adresinizde", icon: "⌂" },
];

export default function OrderTrackingPage() {
  const [orderNo, setOrderNo] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("Sipariş sorgulama servisi henüz mağaza sipariş sistemiyle bağlanmadı. Sipariş durumunuzu öğrenmek için WhatsApp destek hattımıza yazabilirsiniz.");
  }
  return <main className="tracking-shell">
    <header className="tracking-header">
      <Link href="/" className="tracking-brand"><span className="tracking-mark">PA</span><span>PARÇA <b>ATLASI</b><small>OTOMOTİV PARÇA ARAŞTIRMA</small></span></Link>
      <Link href="/" className="tracking-back">← Ana sayfaya dön</Link>
    </header>
    <section className="tracking-hero">
      <div className="tracking-kicker"><span/> SİPARİŞ TAKİBİ</div>
      <h1>Parçanız nerede,<br/><em>anında görün.</em></h1>
      <p>Sipariş numaranız ve e-posta adresinizle siparişinizin hangi aşamada olduğunu, kargo takip numarasını ve tutarını öğrenin.</p>
    </section>
    <section className="tracking-steps" aria-label="Sipariş aşamaları">
      {stages.map((stage,index)=><article className="tracking-step" key={stage.title}>
        <div className="tracking-step-icon">{stage.icon}</div>
        <div className="tracking-step-copy"><b>{stage.title}</b><span>{stage.description}</span></div>
        {index < stages.length-1 && <div className="tracking-step-line"/>}
      </article>)}
    </section>
    <section className="tracking-content">
      <div className="tracking-form-card">
        <div className="tracking-form-heading"><span className="tracking-kicker">SİPARİŞİNİZİ BULUN</span><h2>Siparişini sorgula</h2><p>Bilgiler sipariş onay e-postanızda yer alır.</p></div>
        <form onSubmit={submit}>
          <label htmlFor="order-number">Sipariş numarası</label>
          <input id="order-number" value={orderNo} onChange={event=>setOrderNo(event.target.value)} placeholder="Örn. PA-2026-00125" required autoComplete="off"/>
          <label htmlFor="order-email">E-posta adresi</label>
          <input id="order-email" type="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="Sipariş verirken kullandığınız e-posta" required autoComplete="email"/>
          <button type="submit">Siparişimi sorgula <span>→</span></button>
        </form>
        {message && <div className="tracking-notice" role="status">{message}</div>}
        <div className="tracking-privacy"><span>♧</span> Bilgileriniz paylaşılmaz <i/> <span>◷</span> Anlık durum</div>
      </div>
      <aside className="tracking-help">
        <div className="tracking-help-icon">✳</div>
        <span className="tracking-kicker">YARDIMA MI İHTİYACINIZ VAR?</span>
        <h3>Siparişinizle ilgili<br/>yanınızdayız.</h3>
        <p>WhatsApp&apos;tan bize ulaşın. “Siparişim nerede?” yazmanız yeterli.</p>
        <a href="https://wa.me/905330980559?text=Merhaba%2C%20sipari%C5%9Fimin%20durumunu%20%C3%B6%C4%9Frenmek%20istiyorum." target="_blank" rel="noreferrer">WhatsApp&apos;tan sorun <span>↗</span></a>
        <div className="tracking-account">Üye misiniz? Siparişlerinizi <Link href="/hesabim#orders">Hesabım → Siparişlerim</Link> bölümünden takip edebilirsiniz.</div>
      </aside>
    </section>
    <footer className="tracking-footer">PARÇA ATLASI · Siparişinizin her aşamasında yanınızda.</footer>
  </main>;
}
