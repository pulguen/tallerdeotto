// src/features/Home/Header/HeaderHome.jsx
import { useNavigate } from 'react-router-dom';
import './HeaderHome.css';
import CustomButton from "../../../common/Components/Button/CustomButton";

const HeaderHome = () => {
  const whatsappNumber = '5491123321006';

  const whatsappMessage = encodeURIComponent(
    '¡Hola! Me gustaría trabajar con Taller de Otto y pedir un presupuesto 😊'
  );

  const whatsappLink = `https://wa.me/${whatsappNumber}?text=${whatsappMessage}`;

  const navigate = useNavigate();
  const handleContactClick = (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    navigate('/#contacto');
  };

  return (
    <header className="hero">
      {/* Fondo decorativo suave */}
      <div aria-hidden="true" className="hero-bg">
        <div className="hero-gradient" />
        <svg className="hero-blur" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--brand-500)" />
              <stop offset="100%" stopColor="var(--brand-700)" />
            </linearGradient>
          </defs>
          <circle cx="120" cy="120" r="120" fill="url(#g1)" opacity="0.35" />
          <circle cx="700" cy="300" r="180" fill="url(#g1)" opacity="0.25" />
        </svg>
      </div>

      <div className="hero-inner">
        {/* Columna Izquierda: Logo Grande */}
        <div className="hero-brand-col">
          <img
            src="/logoHome.png"
            alt="Logo Taller de Otto"
            className="hero-logo-big"
            width="400"
            height="142"
            decoding="async"
          />
        </div>

        {/* Columna Derecha: Información */}
        <div className="hero-content">

          <h1 className="hero-title">
            Soluciones <span className="highlight ff-brokenscript">creativas</span> y{' '}
            <span className="highlight ff-brokenscript">tecnológicas</span> para tu próximo proyecto.
          </h1>

          <div className="hero-ctas" role="group" aria-label="Acciones principales">
            <CustomButton
              as="a"
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              variant="primary"
              className="ff-brokenscript"
              startIcon={<i className="fa-brands fa-whatsapp" aria-hidden="true" />}
            >
              Trabajemos juntos
            </CustomButton>

            <CustomButton
              as="a"
              href="#contacto"
              variant="outline-primary"
              onClick={handleContactClick}
              startIcon={<i className="fa-regular fa-envelope" aria-hidden="true" />}
            >
              Enviar mensaje
            </CustomButton>
          </div>

          <div className="hero-stats mt-5" aria-label="Indicadores">
            <div className="stat">
              <span className="stat-number">+10</span>
              <span className="stat-label">Años de trayectoria</span>
            </div>
            <div className="stat">
              <span className="stat-number">4 áreas</span>
              <span className="stat-label">Diseño, web, estampado, impresión</span>
            </div>
            <div className="stat">
              <span className="stat-number">100+</span>
              <span className="stat-label">Proyectos realizados</span>
            </div>
          </div>
        </div>
      </div>

      {/* Separador inferior suave (sin onda) */}
      <div className="hero-divider" aria-hidden="true" />
    </header>
  );
};

export default HeaderHome;
