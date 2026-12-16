import { useState, useEffect } from "react";
import { Swiper, SwiperSlide } from 'swiper/react';
import { A11y, Autoplay, Navigation, Pagination } from 'swiper/modules';

// Estilos Swiper
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

import axios from "../../../context/customAxios";
import CustomButton from "../../../common/Components/Button/CustomButton";
import "./TrabajosRecientes.css";

const getInitialIsDesktop = () => (typeof window !== "undefined" ? window.innerWidth >= 1200 : false);

function ProjectImage({ src, title }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <span className="tr-media__missing">Imagen no disponible</span>;
  }
  return <img src={src} alt={title} loading="lazy" onError={() => setFailed(true)} />;
}

function PortfolioLink() {
  return (
    <CustomButton as="a" href="/portafolio" variant="outline-primary"
      className="tr-btn tr-btn--sm tr-btn--portfolio">
      Ver portafolio completo
    </CustomButton>
  );
}

export default function TrabajosRecientes() {
  const [trabajos, setTrabajos] = useState([]);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [useSwiper, setUseSwiper] = useState(getInitialIsDesktop());

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    // Evita iniciar la consulta si React desmonta el efecto en el mismo ciclo.
    queueMicrotask(async () => {
      if (signal.aborted) return;
      try {
        const { data } = await axios.get("trabajos/?destacado=true", { signal });
        if (signal.aborted) return;
        if (!Array.isArray(data) || data.some(item =>
          !item?.id || typeof item.title !== "string" || typeof item.destacado !== "boolean"
        )) {
          setStatus("error");
          return;
        }
        setTrabajos(data.filter(item => item.destacado).slice(0, 12));
        setStatus("ready");
      } catch {
        if (!signal.aborted) setStatus("error");
      }
    });

    return () => controller.abort();
  }, [attempt]);

  const retry = () => {
    setStatus("loading");
    setAttempt(value => value + 1);
  };

  const getColumns = () => {
    if (window.innerWidth >= 1200) return 6;
    if (window.innerWidth >= 768) return 4;
    return 3;
  };

  const [cols, setCols] = useState(typeof window !== "undefined" ? getColumns() : 3);
  const [visibleCount, setVisibleCount] = useState(typeof window !== "undefined" ? getColumns() : 3);

  useEffect(() => {
    const handleResize = () => {
      const currentCols = getColumns();
      setUseSwiper(currentCols >= 6);
      if (currentCols !== cols) {
        setCols(currentCols);
        setVisibleCount(currentCols);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [cols]);

  const handleLoadMore = () => {
    if (cols === 6) setVisibleCount(12);
    else if (cols === 4) {
      if (visibleCount === 4) setVisibleCount(8);
      else if (visibleCount === 8) setVisibleCount(12);
    } else {
      if (visibleCount === 3) setVisibleCount(6);
      else if (visibleCount === 6) setVisibleCount(12);
    }
  };

  const handleShowLess = () => {
    if (cols === 6) setVisibleCount(6);
    else if (cols === 4) {
      if (visibleCount === 12) setVisibleCount(8);
      else if (visibleCount === 8) setVisibleCount(4);
    } else {
      if (visibleCount === 12) setVisibleCount(6);
      else if (visibleCount === 6) setVisibleCount(3);
    }
  };

  const visibleItems = trabajos.slice(0, Math.min(visibleCount, 12));

  const showLoadMore = visibleCount < 12 && trabajos.length > visibleCount;
  const showShowLess = visibleCount > cols;

  const renderCard = (trabajo) => (
    <article className="tr-card" key={trabajo.id} role={useSwiper ? undefined : "listitem"}>
      <div className="tr-card-header-minimal">
        <span className="tr-project-title">{trabajo.title}</span>
      </div>

      <div className="tr-media">
        <ProjectImage key={trabajo.image_url} src={trabajo.image_url} title={trabajo.title} />
        {trabajo.imagenes && trabajo.imagenes.length > 1 && (
          <div className="tr-badge-photos">
            <i className="fas fa-images"></i> {trabajo.imagenes.length}
          </div>
        )}
      </div>

      <div className="tr-body">
        <div className="tr-caption">
          <span className="tr-caption-text">{trabajo.description}</span>
        </div>
        <div className="tr-tags">
          {Array.isArray(trabajo.tags) && trabajo.tags.length > 0 ? (
            trabajo.tags.slice(0, 3).map((tag) => (
              <span key={tag.id} className="tr-tag-pill" style={{ color: tag.color || "var(--brand-400)" }}>
                #{tag.nombre.replace(/\s+/g, "")}
              </span>
            ))
          ) : trabajo.categoria_display ? (
            <span className="tr-tag-pill">#{trabajo.categoria_display}</span>
          ) : null}
        </div>
      </div>
    </article>
  );

  if (status === "loading") {
    return <div className="tr-loading" role="status">Cargando trabajos destacados…</div>;
  }

  if (status === "error" || trabajos.length === 0) {
    const error = status === "error";
    return (
      <section className="tr-empty">
        <h2 className="home-section__title">Últimos trabajos</h2>
        <p className="home-section__subtitle">Proyectos recientes del Taller.</p>
        <div className="tr-empty__card">
          <i className="fas fa-briefcase tr-empty__icon" aria-hidden="true"></i>
          <h3 role={error ? "alert" : "status"}>
            {error ? "No pudimos cargar los trabajos destacados." : "Aún no hay trabajos destacados."}
          </h3>
          <div className="tr-footer">
            {error && (
              <CustomButton variant="primary" className="tr-btn tr-btn--sm" onClick={retry}>
                Reintentar
              </CustomButton>
            )}
            <PortfolioLink />
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <h2 className="home-section__title">Últimos trabajos</h2>
      <p className="home-section__subtitle">Proyectos recientes del Taller.</p>

      {useSwiper ? (
        <div className="tr-swiper-container">
          <Swiper
            modules={[A11y, Autoplay, Navigation, Pagination]}
            a11y={{
              prevSlideMessage: "Trabajo anterior",
              nextSlideMessage: "Trabajo siguiente",
              paginationBulletMessage: "Ir al trabajo {{index}}",
            }}
            slidesPerView={cols}
            spaceBetween={cols >= 6 ? 20 : 12}
            navigation
            pagination={{ clickable: true, dynamicBullets: true }}
            loop={trabajos.length > cols}
            autoplay={{ delay: 5000, disableOnInteraction: false }}
            className="tr-swiper"
          >
            {trabajos.map((trabajo) => (
              <SwiperSlide key={trabajo.id}>
                {renderCard(trabajo)}
              </SwiperSlide>
            ))}
          </Swiper>

          <div className="tr-footer tr-footer--swiper">
            <PortfolioLink />
          </div>
        </div>
      ) : (
        <>
          <div className="tr-grid" role="list">
            {visibleItems.map(renderCard)}
          </div>

          <div className="tr-footer">
            {(showShowLess || showLoadMore) && <div className="tr-controls">
              {showShowLess && (
                <CustomButton variant="outline-primary" className="tr-btn tr-btn--sm" onClick={handleShowLess}>
                  Ver menos
                </CustomButton>
              )}

              {showLoadMore && (
                <CustomButton variant="primary" className="tr-btn tr-btn--sm" onClick={handleLoadMore}>
                  Ver más
                </CustomButton>
              )}
            </div>}

            <PortfolioLink />
          </div>
        </>
      )}
    </>
  );
}
