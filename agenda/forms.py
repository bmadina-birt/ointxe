from django import forms

from .importers.acta import MAX_PDF_BYTES


class UploadActaForm(forms.Form):
    pdf = forms.FileField(
        label="Acta en PDF",
        widget=forms.ClearableFileInput(attrs={"accept": ".pdf,application/pdf"}),
    )

    def clean_pdf(self):
        file = self.cleaned_data["pdf"]
        if file.size > MAX_PDF_BYTES:
            raise forms.ValidationError("El tamaño máximo es de 8 MB.")
        return file
