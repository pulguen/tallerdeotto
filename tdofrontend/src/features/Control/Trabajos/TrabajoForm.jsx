import React, { useState, useEffect } from 'react';
import axios from '../../../context/customAxios';
import Swal from 'sweetalert2';
import CustomButton from '../../../common/Components/Button/CustomButton';

const ImagePreview = ({ image }) => {
    const [preview, setPreview] = useState(null);
    useEffect(() => {
        if (!image.file) return;
        const url = URL.createObjectURL(image.file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [image.file]);

    return <img src={image.file ? preview : image.image_url || image.image}
        alt={image.file ? 'Imagen nueva' : 'Imagen guardada'}
        style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '4px',
            border: image.file ? '2px solid var(--brand-500)' : undefined }} />;
};

const TrabajoForm = ({ trabajo, onCancel, onSubmit }) => {
    const isEditing = !!trabajo;

    const [formData, setFormData] = useState({
        title: '',
        description: '',
        fecha_realizacion: new Date().toISOString().split('T')[0],
        cliente: '',
        destacado: false,
        orden: 0
    });

    const [availableTags, setAvailableTags] = useState([]);
    const [selectedTags, setSelectedTags] = useState([]);
    const [gallery, setGallery] = useState([]);
    const [removedIds, setRemovedIds] = useState([]);
    const [selected, setSelected] = useState(null);
    const principal = gallery.find(img => img === selected) || gallery[0];
    const nextId = React.useRef(0);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const fetchTags = async () => {
            try {
                const response = await axios.get('trabajos/tags/');
                setAvailableTags(response.data);
            } catch (error) {
                console.error("Error cargando tags:", error);
            }
        };
        fetchTags();
    }, []);

    useEffect(() => {
        if (trabajo) {
            setFormData({
                title: trabajo.title,
                description: trabajo.description,
                fecha_realizacion: trabajo.fecha_realizacion,
                cliente: trabajo.cliente || '',
                destacado: trabajo.destacado,
                orden: trabajo.orden || 0
            });
        }
        setSelectedTags((trabajo?.tags || []).map(tag => tag.id));
        const images = trabajo?.imagenes || [];
        setRemovedIds([]);
        setGallery(images);
        setSelected(images.find(img => img.es_principal) || null);
    }, [trabajo]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    const handleTagToggle = (tagId) => {
        setSelectedTags(prev => (
            prev.includes(tagId)
                ? prev.filter(id => id !== tagId)
                : [...prev, tagId]
        ));
    };

    const handleImageChange = (event) => {
        const added = Array.from(event.target.files, file => ({
            file, key: `new-${nextId.current++}`
        }));
        setGallery(prev => [...prev, ...added]);
        event.target.value = '';
    };

    const removeImage = async (image) => {
        if (!image.file) {
            const result = await Swal.fire({
                icon: 'warning', title: 'Quitar imagen',
                text: 'Se eliminará cuando guardes el trabajo.',
                showCancelButton: true, confirmButtonText: 'Quitar', cancelButtonText: 'Cancelar'
            });
            if (!result.isConfirmed) return;
            setRemovedIds(prev => [...prev, image.id]);
        }
        setGallery(prev => prev.filter(item => item !== image));
        if (image === selected) setSelected(null);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);

        const data = new FormData();
        Object.keys(formData).forEach(key => {
            data.append(key, formData[key]);
        });

        if (selectedTags.length === 0 && trabajo?.tags?.length) {
            data.append('tag_ids', '[]');
        }
        selectedTags.forEach(tagId => {
            data.append('tag_ids', tagId);
        });

        const added = gallery.filter(img => img.file);
        added.forEach(img => data.append('images', img.file));
        removedIds.forEach(id => data.append('remove_image_ids', id));
        if (principal?.file) {
            data.append('principal_new_index', added.indexOf(principal));
        } else if (principal && !principal.es_principal) {
            data.append('principal_image_id', principal.id);
        }

        try {
            const config = {
                headers: { 'Content-Type': 'multipart/form-data' },
            };

            if (isEditing) {
                await axios.put(`trabajos/${trabajo.id}/`, data, config);
                Swal.fire('Exito', 'Trabajo actualizado correctamente', 'success');
            } else {
                await axios.post('trabajos/', data, config);
                Swal.fire('Exito', 'Trabajo creado correctamente', 'success');
            }
            onSubmit();
        } catch (error) {
            console.error('Error al guardar:', error);
            let msg = 'Ocurrio un error al guardar';
            if (error.response?.data?.detail) msg = error.response.data.detail;
            Swal.fire('Error', msg, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="trabajo-admin-form animate-fade-in">
            <div className="form-main-content">
                <div className="trabajo-form-header">
                    <h2>{isEditing ? 'Editar Trabajo' : 'Nuevo Trabajo'}</h2>
                    <p className="text-muted">Complete la informacion del proyecto</p>
                </div>

                <form id="workForm" onSubmit={handleSubmit} className="form-grid-2">
                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                        <label className="form-label">Titulo del Proyecto</label>
                        <input
                            type="text"
                            name="title"
                            className="form-control"
                            value={formData.title}
                            onChange={handleChange}
                            required
                            placeholder="Ej: Rediseño de Identidad Corporativa"
                        />
                    </div>

                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                        <label className="form-label">Etiquetas (Categorias)</label>
                        <div className="tags-container" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {availableTags.map(tag => (
                                <button
                                    type="button"
                                    key={tag.id}
                                    onClick={() => handleTagToggle(tag.id)}
                                    className={`badge-btn ${selectedTags.includes(tag.id) ? 'active' : ''}`}
                                    style={{
                                        padding: '6px 12px',
                                        borderRadius: '20px',
                                        border: '1px solid ' + (selectedTags.includes(tag.id) ? 'var(--brand-500)' : 'var(--border-subtle)'),
                                        backgroundColor: selectedTags.includes(tag.id) ? 'var(--brand-500)' : 'transparent',
                                        color: selectedTags.includes(tag.id) ? '#fff' : 'var(--text-secondary)',
                                        cursor: 'pointer',
                                        fontSize: '0.85rem',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    {tag.nombre}
                                </button>
                            ))}
                            {availableTags.length === 0 && <p className="text-muted text-sm">No hay tags disponibles.</p>}
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Cliente</label>
                        <input
                            type="text"
                            name="cliente"
                            className="form-control"
                            value={formData.cliente}
                            onChange={handleChange}
                            placeholder="Nombre del cliente"
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Fecha de Realizacion</label>
                        <input
                            type="date"
                            name="fecha_realizacion"
                            className="form-control"
                            value={formData.fecha_realizacion}
                            onChange={handleChange}
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Orden de Visualizacion</label>
                        <input
                            type="number"
                            name="orden"
                            className="form-control"
                            value={formData.orden}
                            onChange={handleChange}
                            min="0"
                        />
                        <small className="form-help">Menor numero = aparece primero</small>
                    </div>

                    <div className="form-group checkbox-group" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input
                            type="checkbox"
                            name="destacado"
                            id="destacado"
                            checked={formData.destacado}
                            onChange={handleChange}
                            className="form-checkbox"
                        />
                        <label htmlFor="destacado" className="form-label mb-0" style={{ cursor: 'pointer' }}>Destacar en Home</label>
                    </div>

                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                        <label className="form-label">Descripcion Detallada</label>
                        <textarea
                            name="description"
                            className="form-control"
                            rows="4"
                            value={formData.description}
                            onChange={handleChange}
                            required
                            placeholder="Describa el trabajo realizado..."
                        ></textarea>
                    </div>
                </form>
            </div>

            <div className="form-sidebar form-main-content">
                <div className="form-group">
                    <label className="form-section-title">Galeria de Imagenes</label>

                    <div className="upload-area" style={{ marginBottom: '1rem' }}>
                        <label htmlFor="image-upload" className="custom-file-upload" style={{
                            display: 'block',
                            padding: '1rem',
                            border: '2px dashed var(--border-subtle)',
                            borderRadius: '8px',
                            textAlign: 'center',
                            cursor: 'pointer',
                            color: 'var(--brand-500)'
                        }}>
                            <i className="fa-solid fa-cloud-arrow-up fa-lg mb-2"></i>
                            <div>Agregar Imagenes</div>
                        </label>
                        <input
                            id="image-upload"
                            disabled={submitting}
                            type="file"
                            multiple
                            accept="image/*"
                            onChange={handleImageChange}
                            style={{ display: 'none' }}
                        />
                    </div>

                    <div className="gallery-preview-grid" style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, 1fr)',
                        gap: '8px'
                    }}>
                        {gallery.map((img) => (
                            <div key={img.key ?? img.id} className="gallery-item-preview" style={{ position: 'relative', aspectRatio: '1' }}>
                                <ImagePreview image={img} />
                                <div style={{
                                    position: 'absolute',
                                    inset: 'auto 6px 6px 6px',
                                    display: 'flex',
                                    gap: '6px',
                                    justifyContent: 'space-between'
                                }}>
                                    <button
                                        disabled={submitting}
                                        type="button"
                                        onClick={() => setSelected(img)}
                                        style={{
                                            flex: 1,
                                            border: 'none',
                                            borderRadius: '999px',
                                            padding: '4px 6px',
                                            fontSize: '0.65rem',
                                            background: img === principal ? 'var(--brand-500)' : 'rgba(0,0,0,0.72)',
                                            color: '#fff'
                                        }}
                                    >
                                        {img === principal ? 'Principal' : 'Hacer principal'}
                                    </button>
                                    <button
                                        disabled={submitting}
                                        type="button"
                                        onClick={() => removeImage(img)}
                                        style={{
                                            border: 'none',
                                            borderRadius: '999px',
                                            width: '28px',
                                            background: 'rgba(127, 29, 29, 0.92)',
                                            color: '#fff'
                                        }}
                                        aria-label="Eliminar imagen"
                                    >
                                        x
                                    </button>
                                </div>
                            </div>
                        ))}

                    </div>
                    <small className="form-help text-center d-block mt-2">
                        Los cambios en la galería se aplican al guardar.
                    </small>
                </div>

                <div className="form-actions-sidebar">
                    <CustomButton variant="outline" disabled={submitting} onClick={onCancel} className="w-100 mb-2">
                        Cancelar
                    </CustomButton>
                    <CustomButton type="submit" form="workForm" variant="primary" className="w-100" disabled={submitting}>
                        {submitting ? 'Guardando...' : (isEditing ? 'Actualizar' : 'Crear Trabajo')}
                    </CustomButton>
                </div>
            </div>
        </div>
    );
};

export default TrabajoForm;
